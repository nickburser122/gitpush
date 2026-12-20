export function Mark() {
  return (
    <svg
      width="34"
      height="34"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="-1 -1 42 42"
    >
      <rect
        x="4"
        y="4"
        width="32"
        height="32"
        rx="7"
        transform="rotate(45 20 20)"
        fill="currentColor"
      />
      <path
        d="M17 32V10m-6 6 6-6 6 6m-6 11 10-6"
        fill="none"
        stroke="var(--mark-ink, #09171b)"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="27" cy="21" r="3.8" fill="var(--mark-ink, #09171b)" />
    </svg>
  );
}
