import { useSync } from '@/features/sync/useSync';
import { usePreferences } from '@/features/records/usePreferences';
import { motion } from 'motion/react';
import { NavLink } from 'react-router-dom';
import { Settings } from 'lucide-react';
import { Brand } from './Brand';
import { NAV_GROUPS } from './navItems';
import { useAuth } from '@/features/auth/useAuth';
import { useProfile } from '@/hooks/useStudyData';
import { cn, initials } from '@/lib/utils';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  onOpenSettings: () => void;
}

export function Sidebar({ collapsed, onToggle, onOpenSettings }: SidebarProps) {
  const { user, configured } = useAuth();
  const sync = useSync();
  const status = configured ? sync.status : 'device';
  const storage = {
    device: 'Saved on this device',
    saving: 'Saving',
    synced: 'Synced',
    pending: 'Pending changes',
    failed: 'Sync failed',
    offline: 'Offline',
  }[status];
  const { data: profile } = useProfile();
  const name = profile?.display_name || user?.email?.split('@')[0] || 'Aspirant';
  const email = profile?.email || user?.email || 'Local profile';
  const { prefs } = usePreferences(user!.id);

  return (
    <aside className="bp-side flex h-full flex-col overflow-hidden border-r border-line bg-surface/65 backdrop-blur-xl">
      <div
        className={cn(
          'flex items-center px-3',
          collapsed ? 'flex-col gap-3 pb-2 pt-4' : 'h-16 justify-between',
        )}
      >
        <Brand compact={collapsed} />
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <span className="nav-switch desktop-switch" data-compact={collapsed} aria-hidden>
            <i />
            <i />
            <i />
          </span>
        </button>
      </div>

      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-3" aria-label="Primary navigation">
        {NAV_GROUPS.map((group, groupIndex) => (
          <div
            key={group.label}
            className={cn(groupIndex > 0 && (collapsed ? 'mt-2 border-t border-line/70 pt-2' : 'mt-3'))}
          >
            {!collapsed ? (
              <p className="px-3 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
                {group.label}
              </p>
            ) : null}
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  aria-label={item.label}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'focus-ring group relative flex h-10 items-center rounded-xl text-sm font-medium transition-colors duration-200',
                      collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                      isActive ? 'text-ink' : 'text-muted hover:bg-surface-2/80 hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          className="absolute inset-0 rounded-xl border border-accent/20 bg-accent/10"
                          transition={{
                            type: 'spring',
                            stiffness: 520,
                            damping: 40,
                            mass: 0.6,
                          }}
                        />
                      ) : null}
                      <item.icon
                        className={cn(
                          'relative z-10 h-[18px] w-[18px] shrink-0 transition-colors',
                          isActive ? 'text-accent' : 'text-faint group-hover:text-muted',
                        )}
                        strokeWidth={isActive ? 2.2 : 1.9}
                      />
                      {!collapsed ? <span className="relative z-10 truncate">{item.label}</span> : null}
                      {!collapsed && isActive ? (
                        <span className="relative z-10 ml-auto h-1.5 w-1.5 rounded-full bg-accent" />
                      ) : null}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-line/80 p-3">
        <button
          onClick={onOpenSettings}
          aria-label="User profile"
          className={cn(
            'w-full text-left flex items-center rounded-xl hover:bg-surface-2',
            collapsed ? 'justify-center py-1.5' : 'gap-2.5 px-2 py-1.5',
          )}
        >
          <div className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full border border-accent/25 bg-accent/12 text-[11px] font-semibold text-accent">
            {prefs.image ? (
              <img className="size-8 rounded-full object-cover" alt="" src={prefs.image} />
            ) : (
              initials(name, email)
            )}
            <span
              role="img"
              title={storage}
              aria-label={storage}
              className={cn(
                'absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-surface',
                status === 'failed'
                  ? 'bg-danger'
                  : status === 'offline' || status === 'pending'
                    ? 'bg-warning'
                    : status === 'saving'
                      ? 'bg-info'
                      : 'bg-success',
              )}
            />
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium leading-4 text-ink">{name}</p>
              <p className="truncate text-[11px] leading-4 text-faint">{email}</p>
            </div>
          ) : null}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings"
          aria-label="Settings"
          className={cn(
            'focus-ring group relative flex h-10 w-full items-center rounded-xl text-sm font-medium text-muted transition-colors hover:bg-surface-2/80 hover:text-ink',
            collapsed ? 'justify-center px-0' : 'gap-3 px-3',
          )}
        >
          <Settings
            className="h-[18px] w-[18px] shrink-0 text-faint transition-colors group-hover:text-muted"
            strokeWidth={1.9}
          />
          {!collapsed ? <span>Settings</span> : null}
        </button>
      </div>
    </aside>
  );
}
