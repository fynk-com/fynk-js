import { NdaForm } from './nda-form';

export default function Page() {
  return (
    <section className="card">
      <p className="eyebrow">Before we share the details</p>
      <h1>Sign our NDA</h1>
      <p className="lead">Fill in four fields. Your contract is ready in a few seconds, and you sign it online.</p>
      <NdaForm />
    </section>
  );
}
