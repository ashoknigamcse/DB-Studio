const BLUE = '#5b9bf7'
const ORANGE = '#f7a35b'

/** DB Studio's mark - a database cylinder (what it connects to) with a rising bar-chart trend cut into its
 * front face (what it turns that data into), in the app's existing blue/orange two-tone icon language
 * (chartIcons.tsx) rather than a generic monogram badge. `withWordmark` adds the "DB Studio" name next to it. */
export default function DbStudioLogo({ size = 36, withWordmark = true }: { size?: number; withWordmark?: boolean }) {
  return (
    <span className="db-logo">
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="24" cy="10" rx="18" ry="7" fill={BLUE} />
        <path d="M6 10 V38 C6 41.9 14.1 45 24 45 C33.9 45 42 41.9 42 38 V10" fill={BLUE} opacity="0.22" />
        <path d="M6 10 V38 C6 41.9 14.1 45 24 45 C33.9 45 42 41.9 42 38 V10" stroke={BLUE} strokeWidth="2.2" fill="none" />
        <path d="M6 24 C6 27.9 14.1 31 24 31 C33.9 31 42 27.9 42 24" stroke={BLUE} strokeWidth="2.2" fill="none" opacity="0.6" />
        <rect x="15" y="30" width="5" height="9" rx="1" fill={ORANGE} />
        <rect x="22" y="24" width="5" height="15" rx="1" fill={ORANGE} />
        <rect x="29" y="19" width="5" height="20" rx="1" fill={ORANGE} />
      </svg>
      {withWordmark && <span className="db-logo-wordmark">DB Studio</span>}
    </span>
  )
}
