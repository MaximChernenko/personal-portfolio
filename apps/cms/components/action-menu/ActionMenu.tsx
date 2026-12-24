"use client";

// The menu under a `MenuButton` (an entry's Reorder menu, a chip's actions,
// [Add project]): rendered in place, after its button, and unmounted once it
// has faded away. Its items stay as they were while it does: a choice often
// changes them.
import { Menu, useMenuContext, useStoreState } from "@ariakit/react";
import type { ReactNode } from "react";
import { Held } from "@/components/held/Held";
import { usePopupSide } from "@/lib/popup";

export function ActionMenu({
  className,
  children,
}: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const menu = useMenuContext();
  const open = useStoreState(menu, "open");
  return (
    <Menu
      {...usePopupSide(menu)}
      portal={false}
      unmountOnHide
      gutter={4}
      className={className}
    >
      <Held held={open !== true}>{children}</Held>
    </Menu>
  );
}
