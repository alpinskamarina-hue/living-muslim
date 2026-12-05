// The Moroccan header of the nikah service (mockup v2, 05.12.2026): teal arch with zellige and a lantern.
export const Lamp = () => (
  <svg className="nko-lamp" viewBox="0 0 26 40" aria-hidden="true"><path d="M13 0v6M7 10h12l3 8-3 12H7L4 18z" fill="#f3c766" opacity=".85" /><path d="M9 30h8l-2 6h-4z" fill="#f3c766" /></svg>
);
export const Arch = ({ t, s }: { t: string; s?: string }) => <div className="nko-hd"><Lamp /><b>{t}</b>{s && <p>{s}</p>}</div>;
