export function PageHeader({ title, description, action }) {
  return (
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end sm:justify-between gap-3 sm:gap-4 mb-5 sm:mb-6 pb-4 border-b border-border">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight leading-tight">{title}</h1>
        {description && <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">{action}</div>}
    </div>
  );
}
