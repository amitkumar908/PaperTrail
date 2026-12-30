import Link from "next/link";
import { useRef } from "react";
import { Archive, ArrowUpRight, FolderOpen, Menu, PanelsTopLeft, Plus, Rows3, Sunrise, X } from "lucide-react";
import { Brand } from "./Brand";

export function Navigation({ current, demo, add }: { current: string; demo: boolean; add?: () => void }) {
  const prefix = demo ? "/demo" : "";
  const drawer = useRef<HTMLDialogElement>(null);
  function links(mobile: boolean) {
    function close() {
      if (mobile) drawer.current?.close();
    }
    const item = (href: string, label: string, Icon: typeof Archive) => (
      <Link
        href={href}
        onClick={close}
        className={"nav-item" + (current === href ? " current" : "")}
        aria-current={current === href ? "page" : undefined}
      >
        <Icon size={17} />
        {label}
      </Link>
    );
    return (
      <>
        <nav aria-label="Operations views">
          <span className="nav-label">Workspace</span>
          {item("/", "All orders", Rows3)}
          {item("/demo", "Demo", PanelsTopLeft)}
          {item(prefix + "/morning", "Today’s 10", Sunrise)}
          <span className="nav-label">Management</span>
          {item(prefix + "/archived", "Archived orders", Archive)}
          {add && (
            <button
              className="nav-create"
              onClick={() => {
                close();
                add();
              }}
            >
              <Plus size={15} />
              Add order
            </button>
          )}
        </nav>
        <div className="side-bottom">
          <span className="nav-label">Customer</span>
          <Link href={prefix + "/track"} prefetch={false} className="nav-item portal" onClick={close}>
            <FolderOpen size={17} />
            Customer tracking
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </>
    );
  }
  return (
    <>
      <aside className="sidebar">
        <Brand />
        {links(false)}
      </aside>
      <header className="mobile-bar">
        <Brand />
        <button
          aria-label="Open navigation"
          className="icon-button"
          onClick={() => drawer.current?.showModal()}
        >
          <Menu size={20} />
        </button>
      </header>
      <dialog ref={drawer} className="nav-drawer" aria-label="Workspace navigation">
        <div className="sheet-top">
          <Brand />
          <button
            className="icon-button"
            aria-label="Close navigation"
            onClick={() => drawer.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {links(true)}
      </dialog>
    </>
  );
}
