import {
  Car,
  Clapperboard,
  Home,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Stethoscope,
  Utensils,
  Zap,
  Package,
} from "lucide-react";

const icons: Record<string, typeof Receipt> = {
  general: Receipt,
  food: Utensils,
  groceries: ShoppingCart,
  rent: Home,
  utilities: Zap,
  transport: Car,
  entertainment: Clapperboard,
  travel: Plane,
  shopping: ShoppingBag,
  health: Stethoscope,
  other: Package,
};

export function CategoryMark({
  id,
  size = 18,
}: {
  id: string;
  size?: number;
}) {
  const Icon = icons[id] ?? Receipt;
  return (
    <span className="grid h-10 w-10 place-items-center rounded-lg bg-[var(--raised)] text-[var(--ink-2)]">
      <Icon size={size} strokeWidth={1.5} />
    </span>
  );
}
