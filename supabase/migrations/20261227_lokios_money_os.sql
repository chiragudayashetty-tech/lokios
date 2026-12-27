-- LokiOS Money OS: Additive, non-breaking schema upgrade
-- Adds accounts/cards, category budgets, custom categories, split bills,
-- EMI/bill metadata on subscriptions, richer fields on budget_logs,
-- and hashed webhook tokens for SMS/UPI auto-capture.

-- 1. Accounts & payment methods (banks, UPI wallets, credit cards, cash)
CREATE TABLE IF NOT EXISTS public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'upi' CHECK (type IN ('bank', 'upi', 'credit_card', 'cash', 'wallet', 'investment')),
  provider TEXT,
  last4 TEXT,
  balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  credit_limit NUMERIC(14, 2),
  billing_day INTEGER CHECK (billing_day IS NULL OR (billing_day >= 1 AND billing_day <= 31)),
  due_day INTEGER CHECK (due_day IS NULL OR (due_day >= 1 AND due_day <= 31)),
  color TEXT DEFAULT '#10b981',
  is_default BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_accounts_user ON public.accounts(user_id);

ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "accounts_select_own" ON public.accounts;
DROP POLICY IF EXISTS "accounts_insert_own" ON public.accounts;
DROP POLICY IF EXISTS "accounts_update_own" ON public.accounts;
DROP POLICY IF EXISTS "accounts_delete_own" ON public.accounts;

CREATE POLICY "accounts_select_own" ON public.accounts FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "accounts_insert_own" ON public.accounts FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "accounts_update_own" ON public.accounts FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "accounts_delete_own" ON public.accounts FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- 2. Extend budget_logs additively (preserves all existing rows)
ALTER TABLE public.budget_logs
  ADD COLUMN IF NOT EXISTS tx_type TEXT NOT NULL DEFAULT 'expense',
  ADD COLUMN IF NOT EXISTS merchant TEXT,
  ADD COLUMN IF NOT EXISTS payment_mode TEXT,
  ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS external_ref TEXT;

DO $$ BEGIN
  ALTER TABLE public.budget_logs
    ADD CONSTRAINT budget_logs_tx_type_check CHECK (tx_type IN ('expense', 'income', 'transfer'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_budget_logs_user_tx_type ON public.budget_logs(user_id, tx_type);
CREATE INDEX IF NOT EXISTS idx_budget_logs_account_id ON public.budget_logs(account_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_budget_logs_user_external_ref
  ON public.budget_logs(user_id, external_ref)
  WHERE external_ref IS NOT NULL;

-- 3. Extend business_expenses with account_id and external_ref for imports/dedup
ALTER TABLE public.business_expenses
  ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS external_ref TEXT;

CREATE INDEX IF NOT EXISTS idx_business_expenses_account_id ON public.business_expenses(account_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_business_expenses_user_external_ref
  ON public.business_expenses(user_id, external_ref)
  WHERE external_ref IS NOT NULL;

-- 4. Extend subscriptions for EMIs & bills
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'subscription',
  ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS total_emis INTEGER,
  ADD COLUMN IF NOT EXISTS paid_emis INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS notes TEXT;

DO $$ BEGIN
  ALTER TABLE public.subscriptions
    ADD CONSTRAINT subscriptions_kind_check CHECK (kind IN ('subscription', 'emi', 'bill'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_subscriptions_account_id ON public.subscriptions(account_id);

-- 5. Per-category monthly budgets
CREATE TABLE IF NOT EXISTS public.category_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal', 'business')),
  monthly_limit NUMERIC(14, 2) NOT NULL CHECK (monthly_limit >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, category_id, scope)
);

CREATE INDEX IF NOT EXISTS idx_category_budgets_user ON public.category_budgets(user_id, scope);

ALTER TABLE public.category_budgets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "category_budgets_select_own" ON public.category_budgets;
DROP POLICY IF EXISTS "category_budgets_insert_own" ON public.category_budgets;
DROP POLICY IF EXISTS "category_budgets_update_own" ON public.category_budgets;
DROP POLICY IF EXISTS "category_budgets_delete_own" ON public.category_budgets;

CREATE POLICY "category_budgets_select_own" ON public.category_budgets FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "category_budgets_insert_own" ON public.category_budgets FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "category_budgets_update_own" ON public.category_budgets FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "category_budgets_delete_own" ON public.category_budgets FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- 6. Custom categories
CREATE TABLE IF NOT EXISTS public.custom_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  label TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'Tag',
  color TEXT NOT NULL DEFAULT '#10b981',
  scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal', 'business')),
  exclude_daily BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, slug, scope)
);

CREATE INDEX IF NOT EXISTS idx_custom_categories_user ON public.custom_categories(user_id, scope);

ALTER TABLE public.custom_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "custom_categories_select_own" ON public.custom_categories;
DROP POLICY IF EXISTS "custom_categories_insert_own" ON public.custom_categories;
DROP POLICY IF EXISTS "custom_categories_update_own" ON public.custom_categories;
DROP POLICY IF EXISTS "custom_categories_delete_own" ON public.custom_categories;

CREATE POLICY "custom_categories_select_own" ON public.custom_categories FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "custom_categories_insert_own" ON public.custom_categories FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "custom_categories_update_own" ON public.custom_categories FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "custom_categories_delete_own" ON public.custom_categories FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- 7. Split bills & participants
CREATE TABLE IF NOT EXISTS public.split_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  total_amount NUMERIC(14, 2) NOT NULL CHECK (total_amount > 0),
  paid_by TEXT NOT NULL DEFAULT 'You',
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  category TEXT NOT NULL DEFAULT 'food',
  notes TEXT,
  settled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_split_bills_user_date ON public.split_bills(user_id, date DESC);

ALTER TABLE public.split_bills ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "split_bills_select_own" ON public.split_bills;
DROP POLICY IF EXISTS "split_bills_insert_own" ON public.split_bills;
DROP POLICY IF EXISTS "split_bills_update_own" ON public.split_bills;
DROP POLICY IF EXISTS "split_bills_delete_own" ON public.split_bills;

CREATE POLICY "split_bills_select_own" ON public.split_bills FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "split_bills_insert_own" ON public.split_bills FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "split_bills_update_own" ON public.split_bills FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "split_bills_delete_own" ON public.split_bills FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS public.split_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  split_id UUID NOT NULL REFERENCES public.split_bills(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  share_amount NUMERIC(14, 2) NOT NULL CHECK (share_amount >= 0),
  paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  settled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_split_participants_split ON public.split_participants(split_id);
CREATE INDEX IF NOT EXISTS idx_split_participants_user ON public.split_participants(user_id);

ALTER TABLE public.split_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "split_participants_select_own" ON public.split_participants;
DROP POLICY IF EXISTS "split_participants_insert_own" ON public.split_participants;
DROP POLICY IF EXISTS "split_participants_update_own" ON public.split_participants;
DROP POLICY IF EXISTS "split_participants_delete_own" ON public.split_participants;

CREATE POLICY "split_participants_select_own" ON public.split_participants FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "split_participants_insert_own" ON public.split_participants FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "split_participants_update_own" ON public.split_participants FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "split_participants_delete_own" ON public.split_participants FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- 8. Hashed webhook tokens for SMS / UPI auto-capture endpoint
CREATE TABLE IF NOT EXISTS public.ingest_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Phone SMS Forwarder',
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ingest_tokens_user ON public.ingest_tokens(user_id);

ALTER TABLE public.ingest_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ingest_tokens_select_own" ON public.ingest_tokens;
DROP POLICY IF EXISTS "ingest_tokens_insert_own" ON public.ingest_tokens;
DROP POLICY IF EXISTS "ingest_tokens_update_own" ON public.ingest_tokens;
DROP POLICY IF EXISTS "ingest_tokens_delete_own" ON public.ingest_tokens;

CREATE POLICY "ingest_tokens_select_own" ON public.ingest_tokens FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "ingest_tokens_insert_own" ON public.ingest_tokens FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "ingest_tokens_update_own" ON public.ingest_tokens FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "ingest_tokens_delete_own" ON public.ingest_tokens FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- Explicit Data API grants for authenticated role (RLS governs row access)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.accounts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.category_budgets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custom_categories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.split_bills TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.split_participants TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ingest_tokens TO authenticated;
