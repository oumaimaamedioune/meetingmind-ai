import type { LucideIcon } from 'lucide-react';

export default function EmptyState({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="card empty">
      <div className="icon-circle">
        <Icon size={24} />
      </div>
      <h3>{title}</h3>
      {children}
    </div>
  );
}
