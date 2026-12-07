import { AgreementTermsInput, buildAgreementTermsV2027 } from '../lib/vesselAgreementTerms';

interface Props {
  agreement: AgreementTermsInput;
  headingClassName?: string;
}

// Renders the 2027+ contract wording. Inherits text color and size from its container,
// so it fits the dark form preview and the white printable/signing views alike.
export const AgreementTermsV2027 = ({ agreement, headingClassName = 'font-bold text-sm mt-3' }: Props) => {
  const doc = buildAgreementTermsV2027(agreement);
  return (
    <>
      <p><strong>{doc.title}</strong></p>
      <p>{doc.intro}</p>

      <h3 className={headingClassName}>Recitals</h3>
      {doc.recitals.map((r) => (
        <p key={r.label}><strong>{r.label}</strong> {r.text}</p>
      ))}
      <p>{doc.recitalsClosing}</p>

      <h3 className={headingClassName}>Terms and Conditions</h3>
      {doc.terms.map((t, i) => {
        const num = /^\d+\./.test(t.text) ? t.text.slice(0, t.text.indexOf('.') + 1) : '';
        const rest = num ? t.text.slice(num.length).trimStart() : t.text;
        return (
          <div key={i}>
            <p>{num && <strong>{num}</strong>} {rest}</p>
            {t.subs && (
              <div className="ml-4 space-y-1">
                {t.subs.map((s, j) => <p key={j}>{s}</p>)}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};
