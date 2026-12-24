import {
  BedIcon,
  ClapperboardIcon,
  Gamepad2Icon,
  GiftIcon,
  type LucideIcon,
  MonitorIcon,
  ShoppingBagIcon,
  TvIcon,
} from "lucide-react";

import type { TRewardIcon } from "@/components/reward-card/reward.types";

const ICONS: Record<TRewardIcon, LucideIcon> = {
  tv: TvIcon,
  gamepad: Gamepad2Icon,
  bed: BedIcon,
  bag: ShoppingBagIcon,
  clapperboard: ClapperboardIcon,
  monitor: MonitorIcon,
  gift: GiftIcon,
};

export interface IRewardIconProps {
  icon: TRewardIcon;
}

export function RewardIcon({ icon }: IRewardIconProps) {
  const Icon = ICONS[icon];

  return (
    <span
      aria-hidden="true"
      className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
    >
      <Icon className="size-5" />
    </span>
  );
}
