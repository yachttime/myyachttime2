// Contract wording for Vessel Management Agreements, by version.
//
// Agreements for season_year 2026 and earlier keep rendering the original wording
// that lives inline in each component, so contracts that were already signed are
// never re-worded. Agreements for 2027 and later use the wording in this file.
// Every renderer (form preview, printable view, public signing page, PDF) reads
// the 2027+ text from here, so it is edited in one place.

export const AGREEMENT_TERMS_V2027_FROM_YEAR = 2027;

export interface AgreementTermsInput {
  season_year?: number | null;
  vessel_name?: string | null;
  contract_date?: string | null;
  season_trips?: number | null;
  off_season_trips?: number | null;
  per_trip_fee?: number | null;
  annual_fee?: number | null;
  manager_name?: string | null;
  manager_address?: string | null;
  owner_entity_name?: string | null;
  owner_entity_type?: string | null;
  signer_title?: string | null;
  notice_address?: string | null;
}

export interface AgreementLabeledText {
  label: string;
  text: string;
}

export interface AgreementTermsDoc {
  title: string;
  intro: string;
  recitals: AgreementLabeledText[];
  recitalsClosing: string;
  terms: { text: string; subs?: string[] }[];
}

export function usesTermsV2027(agreement: { season_year?: number | null }): boolean {
  return (agreement.season_year ?? 0) >= AGREEMENT_TERMS_V2027_FROM_YEAR;
}

/**
 * Formats a date-only value ("YYYY-MM-DD") without shifting it a day.
 * `new Date('2026-01-01')` is midnight UTC, which is Dec 31 in Arizona, so
 * date-only fields must never be formatted in a local time zone.
 */
export function formatDateOnly(
  value: string | null | undefined,
  style: 'short' | 'long' = 'short'
): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return new Date(value).toLocaleDateString('en-US', { timeZone: 'America/Phoenix' });
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return style === 'long'
    ? date.toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })
    : date.toLocaleDateString('en-US', { timeZone: 'UTC' });
}

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function ownerPartyName(ag: AgreementTermsInput): string {
  const name = ag.owner_entity_name?.trim();
  const type = ag.owner_entity_type?.trim();
  if (name && type) return `${name}, ${type}`;
  if (name) return name;
  return '___________________________';
}

export function buildAgreementTermsV2027(ag: AgreementTermsInput): AgreementTermsDoc {
  const annualFee = Number(ag.annual_fee ?? 8000);
  const perTrip = Number(ag.per_trip_fee ?? 350);
  const seasonTrips = ag.season_trips || 0;
  const offSeasonTrips = ag.off_season_trips || 0;
  const totalTrips = seasonTrips + offSeasonTrips;
  const tripTotal = totalTrips * perTrip;
  const contractDate = ag.contract_date ? formatDateOnly(ag.contract_date, 'long') : '_________________';
  const noticeTo = [ownerPartyName(ag), ag.notice_address?.trim()].filter(Boolean).join(', ');

  return {
    title: 'This Vessel Management Agreement ("Agreement")',
    intro: `is made between Competition Auto Super Center Inc., dba AZ Marine, an authorized vendor of Antelope Point Holdings LLC, as liaison (hereinafter "Liaison") for mechanical inspection and maintenance matters at Antelope Point Holdings Marina at Lake Powell (the "Marina"), and ${ownerPartyName(ag)}, the corporation, limited liability company, limited partnership or other legal entity ("Boatco") that owns the vessel ${ag.vessel_name?.trim() || '___________________________'} at the Marina, acting through its President or other designated representative. (Collectively, Liaison and Boatco are the "Parties" to this Agreement.) Entered on ${contractDate}.`,
    recitals: [
      { label: 'A:', text: 'The Parties to this Agreement desire to have a central point of communication to handle Mechanical Inspections and maintenance issues. Authorized contact information; AZ Marine approved contact information are as follows: Phone 928-637-6500, Website www.azmarine.net, Email accounts jeff@azmarine.net, karen.stanley17@gmail.com, sales@azmarine.net, service@azmarine.net. AZ Marine is using the web-based app My Yacht Time to schedule repairs and communicate with all owners and managers; billing will also be managed within this program. www.myyachttime.com fees for the use of this app are included in the standard management fees. AZ Marine and My Yacht Time are affiliated. Company\'s Mailing address PO BOX 2184 Flagstaff AZ. 86003 (we are unable to get mail directly at the store so it will be returned if you send anything by US Mail. UPS and FedEx only). With respect to our valued employees, we ask you to please use these forms of contact only. If an employee calls from their personal cellphone, that is for them to get a clear understanding of the services needed or being requested. All scheduling for services must go through the office phone numbers, please do not call employees directly to schedule new services. Customers that abuse this policy will cause this contract to be canceled and/or voided.' },
      { label: 'B:', text: 'The Marina provides a harbor for vessels of all kinds ("Vessel(s)") at Lake Powell.' },
      { label: 'C:', text: 'AZ Marine as Liaison has the exclusive authority to handle Mechanical Inspections and maintenance matters for vessels at the Marina, as an authorized vendor of Antelope Point Holdings LLC, and will serve as the central point of contact between the parties for those matters.' },
      { label: 'D:', text: 'Boatco is an organization of vessel owners who use the Marina.' },
      { label: 'E:', text: 'Boatco holds title or property interest in the vessels.' },
      { label: 'F:', text: 'Boatco represents the owners and holders of shares, interest and equity in Boatco in all matters arising out of this Agreement including all matters relating to the vessels\' location and use in the Marina, regardless of whether the claim is based on contract, tort, liability, product liability or otherwise.' },
      { label: 'G:', text: 'By their purchase of their equity interest in Boatco and their selection of the President and Treasurer or other authorized representative(s) of Boatco, the individual shareholders, members, partners and any other equity holders ("Equity Owners") agree and hereby deem that Boatco shall be the exclusive representative of the Equity Owners in all matters including the Services provided hereunder as well as all claims for personal injury or any other claims arising out of their operation and use of the vessels.' },
      { label: 'H:', text: 'Liaison provides Mechanical Inspections and maintenance services for the vessels in the Marina. This includes service technicians who are qualified to provide the various repair, maintenance and renovations services needed for the vessels kept at the Marina.' },
      { label: 'I:', text: 'While some maintenance and repair services can be performed during the season when the vessels are being used ("Services"), typically vessels also need service that cannot be done while the vessel is in the water and being used, but only when the season is over and the vessels are on land in storage ("Off-Season Services"). Most Equity Owners and vessel users are gone from the Marina when the Off-Season Services are performed.' },
      { label: 'J:', text: 'Boatco desires to have Liaison provide its Mechanical inspections and Maintenance services, including the repair and maintenance Services and Off-Season Services to Boatco.' },
    ],
    recitalsClosing: 'Therefore, for the consideration stated herein the Parties agree as follows:',
    terms: [
      { text: '1. Liaison will provide mechanical inspections and maintenance service to Boatco, including a maintenance budget for in-season and any off-season repairs needed.' },
      { text: `2. Boatco, on behalf of each Equity Owner and vessel, on or before ${contractDate}, the contract start date, shall pay an annual management fee of ${money(annualFee)} ("Annual Fee"). In addition to the Annual Fee, Boatco agrees to pay the Liaison ${money(perTrip)} per turn to do a full 2-hour mechanical inspection of the boat, and Liaison will provide Boatco a report with the findings. The estimated number of trips for this agreement will be ${totalTrips}: ${seasonTrips} in-season trips and ${offSeasonTrips} off-season trips at ${money(perTrip)} each, totaling ${money(tripTotal)}, for a grand total of ${money(annualFee + tripTotal)}. These fees are payable once per season to the Liaison. Boatco understands that repairs and maintenance will be additional.` },
      { text: '3. Rates and Billing. During the term of this Agreement, for any work done on the APM Marina or in dry storage, AZ Marine is required to charge a surcharge of 15% pre-tax per invoice. The 15% will be capped at a retail invoice of $50,000. This 15% will be paid to APM for access to APM properties by AZ Marine. The 15% is non-negotiable. Rates for house systems and gasoline engines will be $175.00 per hour; all diesel engine repairs are $210.00 per hour. Up-lake service calls are not subject to any surcharges and will be paid directly to the Liaison. Up-lake rates are as follows: $750.00 chase boat launch fee (this charge includes all fuel for the work boat) and $325.00 per hour. The hourly charge starts once the chase boat leaves the breakwater, until it returns to the breakwater. If an employee has to use diving gear to repair the boat, there will be an additional dive fee of $500.00 per hour, with a one (1) hour minimum, added to the bill. The rates listed in this Section apply to standard service calls only; emergency response and towing are billed at separate rates. Up-lake billing will be due within 48 hours of Boatco receiving the invoice. Payments made directly to the Liaison will be made only by My Yacht Time ACH. If Boatco needs to pay by credit card, a fee of 3% will be added. Paper checks are not accepted for payment. All payments are due within 48 hours of services being completed. Any invoice not paid on time may be subject to an 18% interest charge.' },
      { text: '4. Agreement as Condition. Becoming a party to and adherence to the terms of this Agreement shall be a condition of receiving Services from Liaison. Boatco\'s right to keep the vessel at and use the Marina is governed by its separate agreement with Antelope Point Holdings LLC.' },
      { text: '5. Liaison. The Parties hereby agree that Liaison shall be the central point of communication for mechanical inspections, maintenance and related matters for the vessel at the Marina.' },
      {
        text: '6. Liaison\'s Rights and Responsibilities. In its dealings with the Boatco representatives, Liaison\'s authority, rights and responsibilities shall include, without limitation, the following:',
        subs: [
          'A - Conducting check-off inspections and pre-trip inspections; these inspections will be documented electronically. The Boatco president can request access to records. Any inspections of the vessel and determining in the Liaison\'s sole discretion any and all needed repairs and maintenance, including without limitation services needed for health, safety, and legal compliance, as well as the Services and Off-Season Services.',
          'B - Coordinating with the Marina on vessel scheduling and access for Services.',
          'C - Collecting fees for Services, and the Marina surcharge described in Section 3, on the Marina\'s behalf.',
          'D - Coordinating and/or providing various management and maintenance services for the Boatco owners and the Marina.',
          'E - Coordinating, without limitation, the above-listed repair, maintenance, and upkeep services by and with the authorized service technicians and other qualified personnel. This includes coordinating all turn services.',
          'F - Complying with applicable law.',
          'G - Following, and reporting violations of, the Marina\'s Rules and Regulations and applicable law (collectively, the above items shall, without limitation, constitute and be referred to as the "Services", including the Off-Season Services referred to herein).',
          'H - Doing all things necessary to provide the optimum level of Mechanical Inspections and vessel maintenance for the Boatco and the Marina.',
          'I - Taking all steps necessary to ensure the Equity Owner or vessel user timely and promptly vacates the vessel by the agreed-upon time in the contract on its last day of use. This means you must be in the slip and offloaded prior to the agreed-upon time. Equity Owners or vessel owners that don\'t have a dedicated mooring slip must depart before the agreed-upon time; failure to do so shall subject Boatco to an additional charge of $500 per each half hour of delay ("Late Departure Fee"). Prompt departure is absolutely necessary because Liaison and its service providers have only the hours between 7am and 6pm of the same day to perform necessary Services to prepare the vessel for occupancy and use by the next user Equity Owner at 6pm. Late Departure Fees not paid by the Equity Owner or vessel user within 5 days shall be billed to and payable by Boatco.',
          'J - The authority and mandate to take corrective action to implement and enforce the above Services (collectively, "Corrective Action") as determined in good faith in Liaison\'s sole discretion.',
        ],
      },
      { text: '7. Hold Harmless, Release and Waiver. In the event Boatco or a vessel user works on his/her own vessel, or uses a third-party vendor (which must be approved in writing by the Liaison prior to any work being done), or uses the vessel after being advised by Liaison or with knowledge that use of the vessel in the Marina may not be safe or prudent, Boatco and/or the vessel user do so at their own risk and hereby release and waive any claims against Liaison, the Marina or any principal or agent of the same, and shall hold harmless and indemnify them against any and all claims. Boatco shall indemnify Liaison and Marina as well as their principals and agents from any event or claims arising out of use of a Boatco vessel in the Marina, regardless of whether the user was or was not an equity holder in Boatco. Vessel users may be required to sign a hold harmless agreement and waiver at the time of usage in the Marina if such use occurs after receiving advice or having knowledge that using the vessel in that condition was unsafe or imprudent.' },
      {
        text: '8. Term and Termination:',
        subs: [
          'A - The term of this Agreement shall be for not less than one (1) year and will automatically renew for successive one-year terms until termination.',
          'B - Boatco commits to this minimum term of one year, after which Boatco may opt out of the Agreement with a 30-day notice.',
          'C - Liaison may terminate this Agreement with thirty (30) days\' prior notice.',
          'D - This Agreement may be terminated without prior notice at any time by the Liaison for good cause. "Cause" includes, without limitation, Boatco\'s (or a vessel user\'s) failure to take Corrective Action, negligent or improper use of the vessel or the Marina, willful or reckless misconduct, or criminal activities. Liaison may report any such conduct to the Marina, which decides any action on marina access.',
          'E - If this Agreement is canceled by Boatco, for any reason, or by Liaison for cause under Section 8D, there will be no discounts on the contract and no refunds of any fees paid. If Liaison terminates without cause under Section 8C, Liaison will refund the unused portion of the Annual Fee, prorated by the number of days remaining in the term, and the fee for any paid turn inspections not yet performed.',
        ],
      },
      { text: '9. Corrective Action and Enforcement. Liaison shall have necessary and proper authority to enforce the Corrective Actions. Boatco\'s failure to complete such Corrective Action within ten (10) days of written notice of the same shall constitute a breach of this Agreement. In the event the Corrective Action, or cause for same, cannot be completed within ten (10) days then the Boatco shall commence, or cause the vessel user to commence, the necessary Corrective Action, proceed diligently to its conclusion and keep the Liaison informed as to the process.' },
      { text: '10. Warranty Disclaimer. Liaison agrees to serve as contact liaison and to perform the Services as listed above and warrants that it shall perform same with diligence and the Services shall be of workmanlike quality. Liaison makes no other warranties express or implied regarding the performance of Services including Off-Season Services, of the repair, maintenance, or other service technicians, or of any other person or party. Liaison disclaims any warranties, express or implied, as to availability, suitability, deadlines, interruptions, or fitness for a particular purpose. Marina makes no warranties express or implied.' },
      { text: '11. Limitation of Liability. Liaison shall not be responsible for, and shall not pay, any amount of incidental, consequential, exemplary, or other direct or indirect damages arising out of Boatco\'s (or its vessel users\') operation of their vessels and any injury to any third party. Liaison shall not be liable to Boatco or the vessel users for contract damages except those arising directly out of this Agreement. Liaison (and Marina) shall not be responsible to Boatco or a vessel user for loss of revenue, loss of profits, loss of goodwill or otherwise, regardless of whether Liaison was advised of the possibility of such losses. In no event shall Liaison\'s liability hereunder to Boatco or the vessel users exceed the amount paid by Boatco for Liaison Services, regardless of whether the claim is based on contract, tort, strict liability, product liability or otherwise. Liaison is not responsible for any damages or losses sustained by Boatco for any products or services Boatco or a vessel user purchased from any third-party vendor, even if Liaison approved the use of such vendor. In any case, no refunds of Liaison\'s service fees will be issued, except as provided in Section 8-E.' },
      { text: '12. Time Limitations on Claims. Any claims by Boatco, its vessel users, agents or affiliates shall be brought within one year of the date the alleged breach or injury is, or reasonably should have been, discovered, and within two years of the date of breach or injury regardless of when same is/was discovered.' },
      { text: '13. Successors and Assigns. This Agreement is not assignable by Boatco, but in any case, shall be binding upon Boatco\'s, the Equity Owners\' and vessel users\' successors, assigns, heirs and personal representatives.' },
      { text: '14. Entire Agreement. This Agreement constitutes the entire agreement and understanding among the Parties hereto and supersedes any prior and contemporaneous agreements, understandings, inducements, and conditions, express or implied, oral, or written, of any nature whatsoever with respect to the subject matter hereof. No amendment of any provision of this Agreement shall be effective against any party unless the party or its lawful agent shall have consented thereto in writing.' },
      { text: '15. Waiver. Neither the failure of nor any delay on the part of either party to exercise any right, remedy, power or privilege under this Agreement shall operate as a waiver thereof, nor shall any single or partial exercise of any right, remedy, power or privilege preclude any other privilege, nor shall any waiver of any right, remedy, power or privilege with respect to any occurrence be construed as a waiver of any right, remedy, power or privilege, with respect to any other occurrence. No waiver shall be effective unless it is in writing and is signed by the party asserted to have granted such waiver.' },
      { text: `16. Notices. All notices or other communications to be given by any party to the other Parties shall be in writing, shall be served by personal delivery or by depositing such notices in the United States mail, certified or registered, return receipt requested, with certification or registration and postage charges prepaid, properly addressed and directed to Liaison or Boatco at the addresses set forth below. Any party may designate a different person or place for notices by delivering a written notice to that effect to the other party, which notice shall be effective after the same is received by the other party. Except as expressly provided in the preceding sentence, all notices shall be deemed to have been delivered upon the earlier of (i) actual receipt as evidenced by a return receipt or other delivery receipt, or (ii) two days after such notice has been deposited for delivery in the office or postal mail box operated by the United States Postal Service. If to Liaison: Competition Auto Super Center Inc. dba AZ Marine, PO Box 2184, Flagstaff, AZ 86003, with a copy to: Antelope Point Holdings LLC, 537 Marina Parkway, Page, AZ 86040. If to Boatco: ${noticeTo || '___________________________'}.` },
      { text: '17. Governing Law, Venue & Jurisdiction. The terms and provisions of this Agreement shall be governed by, construed in accordance with, and interpreted under the laws of the State of Arizona with venue and jurisdiction in Coconino County of Arizona.' },
      { text: '18. Mediation and Arbitration. Notwithstanding the foregoing, in the event a dispute arises out of this Agreement the affected Parties shall meet and confer, with or without legal counsel, to resolve this dispute. If the dispute is not resolved within ten (10) days of the written request to meet and confer, then the Parties shall engage in mediation under the auspices of the American Arbitration Association within thirty (30) days. If the dispute is not resolved by and in mediation, then the dispute shall be heard by a single arbitrator under the Commercial Rules of Arbitration of the American Arbitration Association. The arbitrator\'s award shall be final and may be entered as a judgment in any court of competent jurisdiction.' },
      { text: '19. Attorneys\' Fees. If either party institutes a civil action or arbitration against the other party which claims in any way relate to this Agreement, its formation, or its enforcement, the successful party in any such action shall be entitled to recover from the other party reasonable attorneys\' fees (not to exceed the actual attorneys\' fees incurred), witness fees and expenses, any and all other litigation expenses and court costs incurred in connection with said proceedings.' },
      { text: '20. Counterparts. This Agreement may be executed in any number of counterparts, each of which shall be deemed to be an original as against any party whose signature appears hereon, and all of which shall together constitute one and the same instrument. This Agreement shall become binding when one or more counterparts hereof, individually or taken together, shall bear the signatures of all of the parties reflected hereon as signatories.' },
      { text: '21. Invalidity. The invalidity or unenforceability of any covenant, term or condition of this Agreement, or any portion of any covenant, term or condition of this Agreement, shall not affect any other covenant, term or condition or portion hereof, and this Agreement shall remain in effect as if such invalid or unenforceable covenant, term or condition (or portion hereof) was not contained herein or was reduced to enforceable limits by a court.' },
      { text: '22. Representation by Counsel. Each of the Parties has been represented by or has had the full and fair opportunity to be represented by legal counsel of its, his or her own choice.' },
      { text: '23. Boatco Responsibility. The Boatco shall provide the items listed in Schedule 1 below within ten (10) days of the signed Agreement to the Liaison in order for the Liaison to properly execute this Agreement. Failure to do so will cause this agreement to be terminated without a refund.' },
      { text: '24. Notice of Change in Ownership. The Boatco manager or other authorized representative is responsible for notifying the Liaison in writing of any change in ownership of the vessel or of any equity interest in Boatco within forty-eight (48) hours of the sale or transfer being completed. This notice is required so the Liaison can update owner contact lists, trip schedules, and billing records in My Yacht Time. If Boatco fails to provide timely notice of a change in ownership at any time after this Agreement is signed, Boatco will be charged an administrative fee of $250.00 per occurrence to cover the cost of updating contact lists and trip dates. This fee is payable under the payment terms in Section 3.' },
      { text: '25. Exclusive Mechanical Service Provider. Once the vessel is under this Agreement, the Liaison shall be the sole and exclusive provider of all mechanical work performed on the vessel. No other vendor, contractor, or individual, including Boatco, its Equity Owners, or vessel users, may perform mechanical work on the vessel for the term of this Agreement, except a third-party vendor approved in writing by the Liaison prior to any work being done, as provided in Section 7.' },
      {
        text: '26. My Yacht Time Monitoring System.',
        subs: [
          'A - Equipment Ownership. Any monitoring equipment installed on the vessel is owned by Boatco. Boatco understands and agrees that the My Yacht Time software is the only software compatible with this equipment.',
          'B - Monitoring Agreement and Pricing. Monitoring services, including alert response, are provided under a separate My Yacht Time Monitoring Agreement. Monitoring fees may be included in or separate from the fees in this Agreement, depending on the agreement signed by Boatco, and pricing may vary.',
          'C - Termination of This Agreement. If this Agreement ends for any reason, the monitoring equipment requires a My Yacht Time monitoring-only subscription to continue working.',
          'D - No Guarantee. The monitoring system is a convenience tool and does not replace inspections or Boatco\'s responsibility for the vessel. The Liaison is not liable for any loss or damage resulting from a failure of the equipment, software, power, or cellular or internet service, or from any alert that is delayed or not delivered.',
          'E - Data Consent. Boatco consents to the collection of vessel data through the monitoring system, including location, bilge, pump, and battery data, and agrees that the Liaison may access and view this data.',
        ],
      },
      {
        text: '27. Emergency Response and Right of First Refusal.',
        subs: [
          'A - Emergency Events. All emergency response for the vessel must go through the Liaison. An emergency includes, without limitation, mechanical failure, the vessel being blown off the beach, the vessel striking a rock or other object and taking on water, or the vessel sinking.',
          'B - Right of First Refusal. Boatco and its vessel users shall notify the Liaison first of any emergency event, and the Liaison shall have the right of first refusal for all response, recovery, salvage, and repair work related to that event. If the Liaison declines the work, Boatco may use another provider.',
          'C - Fee for Failure to Offer First Refusal. If Boatco or a vessel user does not give the Liaison the right of first refusal and uses another provider, other than in a life-safety situation under Part D, Boatco shall pay the Liaison a fee equal to ten percent (10%) of the total bill charged by the responding party, which the Parties agree is a reasonable estimate of Liaison\'s lost revenue and coordination costs, which are difficult to calculate. This fee is payable under the payment terms in Section 3.',
          'D - Life Safety Exception. Nothing in this Section prevents anyone from calling 911, the National Park Service, or the U.S. Coast Guard when there is a risk to human life or safety, and no fee under this Section applies to that call. Any work on the vessel beyond the immediate life-safety response remains subject to this Section.',
          'E - Unauthorized Responders. Boatco and its vessel users shall not use any responder that is not authorized by the National Park Service to perform salvage or emergency response work at Lake Powell. If an unauthorized responder performs work on the vessel, Boatco shall pay the Liaison the fee in Part C, calculated on the value of the work performed at the Liaison\'s rates in Section 3, plus Liaison\'s actual cost, at those rates, to inspect the vessel and repair any damage caused by the unauthorized responder, payable under the payment terms in Section 3.',
        ],
      },
      { text: '28. Insurance. Boatco shall maintain the hull and liability insurance the Marina requires as a condition of a slip or dry storage, for the whole term of this Agreement, and shall provide Liaison a current certificate of insurance on request. Boatco will make reasonable efforts to have Liaison named as an additional insured. Lapse of the Marina-required insurance is cause under Section 8D.' },
      { text: '29. Total Loss. If the vessel is destroyed, sinks and is not recovered, or is declared a total or constructive total loss by its insurer, this Agreement ends on the date of the loss, without notice and despite the minimum term in Section 8. The Annual Fee and all turn inspection fees are fully earned and will not be refunded, because Liaison commits to hiring and paying seasonal staff for the full season based on the turns scheduled under this Agreement. Boatco remains responsible for all Services performed before the end of this Agreement, including emergency response, recovery and salvage under Section 27, and for any fees owed under Section 27. Sections 7, 10, 11, 12, 17, 18, 19 and 30 survive termination.' },
      { text: '30. Waiver of Subrogation. Boatco waives, and shall cause its insurers to waive, all rights of recovery and subrogation against Liaison and the Marina, and their principals, employees and agents, for any loss or damage to the vessel or its contents to the extent covered by insurance, or that would have been covered by the insurance the Marina requires. Boatco shall notify its insurers of this waiver and obtain any endorsement needed to make it effective. This waiver applies even if the loss is caused by the negligence of Liaison, but not to loss caused by Liaison\'s gross negligence or willful misconduct.' },
    ],
  };
}
