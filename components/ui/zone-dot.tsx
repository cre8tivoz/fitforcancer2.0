import { cn } from "@/lib/utils"

export type Zone = "green" | "yellow" | "red"

// Dot colours are all at least 3:1 against white and the cream page background.
const ZONE_STYLES: Record<Zone, { dot: string; label: string }> = {
  green: { dot: "bg-[#3f8f5a]", label: "Green" },
  yellow: { dot: "bg-[#b38600]", label: "Yellow" },
  red: { dot: "bg-[#c2412d]", label: "Red" },
}

type ZoneDotProps = {
  zone: Zone
  label?: string
  showLabel?: boolean
  className?: string
}

function ZoneDot({ zone, label, showLabel = true, className }: ZoneDotProps) {
  const style = ZONE_STYLES[zone]
  const text = label ?? style.label
  return (
    <span
      data-slot="zone-dot"
      data-zone={zone}
      className={cn("inline-flex items-center gap-1.5 text-sm text-foreground", className)}
    >
      <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", style.dot)} />
      {showLabel ? <span>{text}</span> : <span className="sr-only">{text}</span>}
    </span>
  )
}

/** Maps legacy zone strings such as "🟢 Green", "Yellow" or "🔴 Red" to a Zone. */
function zoneFromLegacy(value: string): Zone | null {
  const v = value.trim().toLowerCase()
  if (v.includes("🟢") || /\bgreen\b/.test(v)) return "green"
  if (v.includes("🟡") || /\byellow\b/.test(v)) return "yellow"
  if (v.includes("🔴") || /\bred\b/.test(v)) return "red"
  return null
}

export { ZoneDot, zoneFromLegacy }
