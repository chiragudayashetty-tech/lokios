'use client'

import {
  Utensils, ShoppingCart, Car, CreditCard, ShoppingBag, Film,
  HeartPulse, BookOpen, ArrowDownLeft, Landmark, Tag, MoreHorizontal,
} from 'lucide-react'

const ICONS = {
  Utensils,
  ShoppingCart,
  Car,
  CreditCard,
  ShoppingBag,
  Film,
  HeartPulse,
  BookOpen,
  ArrowDownLeft,
  Landmark,
  Tag,
  MoreHorizontal,
}

export default function CategoryIcon({ name, size = 16, color }) {
  const Icon = ICONS[name] || Tag
  return <Icon size={size} style={color ? { color } : undefined} />
}
