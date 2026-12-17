import type { Visitor } from './nda';

/**
 * What fills the blanks in the NDA, by the name of the dynamic field in the template. These are only examples: replace
 * them with what applies to your company, and have a lawyer check the contract.
 */
export function getTerms(visitor: Visitor): Record<string, string> {
  return {
    'Effective Date': new Date().toISOString().slice(0, 10),
    'Party A entity type and jurisdiction': 'limited liability company registered in Austria', // your company
    'Party B entity type and jurisdiction': `company registered in ${visitor.country}`,
    'Agreement purpose': 'evaluation of a possible cooperation',
    'Agreement term duration': 'P2Y', // two years
    'Confidentiality Period': 'P3Y',
    'Governing jurisdiction country': 'Austria',
    Jurisdiction: 'Vienna',
    'Court jurisdiction location': 'Vienna',
    'Applicable regulatory authority name': 'a supervisory authority',
    'Applicable disclosure regulation name': 'the disclosure rules of that authority',
    'Number of counterparts': 'two',
    'Permitted delivery method': 'email',
  };
}
