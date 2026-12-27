import { DpaForm } from './dpa-form';

export default function Page() {
  return (
    <section className="card">
      <p className="eyebrow">Data protection</p>
      <h1>Sign our DPA</h1>
      <p className="lead">Tell us who you are, and your data processing agreement is ready. We have already signed.</p>
      <DpaForm />
    </section>
  );
}
