type PlaceholderPageProps = {
  title: string;
};

export default function PlaceholderPage({ title }: PlaceholderPageProps) {
  return (
    <div className="placeholder-card">
      <h2>{title}</h2>
      <p>Em breve.</p>
    </div>
  );
}
