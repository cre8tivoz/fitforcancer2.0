import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import SupportThisApp from './SupportThisApp';
import { Button } from '@/components/ui/button';
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item';
import { ZoneDot } from '@/components/ui/zone-dot';
import { cn } from '@/lib/utils';

const NEW_TAB_TEXT = <span className="sr-only"> (opens in new tab)</span>;

const EXTERNAL_LINK_CLASS =
  'rounded-sm font-medium text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/** Quiet list of external resources: the title is the link, everything else is muted text. */
const ResourceList: React.FC<{
  items: { title: string; description: string; url: string; meta?: string }[];
}> = ({ items }) => (
  <ItemGroup className="gap-1">
    {items.map((item) => (
      <Item key={item.title} size="sm" className="items-start px-0">
        <ItemContent>
          <ItemTitle className="line-clamp-none w-auto">
            <a href={item.url} target="_blank" rel="noopener noreferrer" className={EXTERNAL_LINK_CLASS}>
              {item.title}
              {NEW_TAB_TEXT}
            </a>
          </ItemTitle>
          <ItemDescription className="line-clamp-none">{item.description}</ItemDescription>
          {item.meta ? <p className="text-xs text-muted-foreground">{item.meta}</p> : null}
        </ItemContent>
      </Item>
    ))}
  </ItemGroup>
);

const CollapsibleCard: React.FC<{
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  id?: string;
  forceOpen?: boolean;
}> = ({ title, children, defaultOpen = false, id, forceOpen = false }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen || forceOpen);
  const contentId = React.useId();

  useEffect(() => {
    if (!forceOpen) return;

    setIsOpen(true);
    window.requestAnimationFrame(() => {
      if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
    });
  }, [forceOpen, id]);

  return (
    <div id={id} className="scroll-mt-28 overflow-hidden rounded-xl border border-border bg-card">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')}
        />
      </button>
      {isOpen && (
        <div id={contentId} className="border-t border-border p-5 sm:p-6">
          {children}
        </div>
      )}
    </div>
  );
};

interface ResourcesProps {
  /** Returns false when other tabs could not all be told to clear. */
  onClearSavedData: () => boolean | void;
}

const Resources: React.FC<ResourcesProps> = ({ onClearSavedData }) => {
  const location = useLocation();
  const [hasClearedSavedData, setHasClearedSavedData] = useState(false);
  const [clearIncomplete, setClearIncomplete] = useState(false);

  const handleClearSavedData = () => {
    setClearIncomplete(onClearSavedData() === false);
    setHasClearedSavedData(true);
  };

  const supportResources = [
    {
      category: 'Exercise Physiologists & Physical Support',
      items: [
        {
          title: 'ESSA - Find an Accredited Exercise Physiologist',
          description: 'Search for an AEP with oncology experience who can help tailor movement to your treatment, symptoms, and current capacity.',
          url: 'https://www.essa.org.au/find-aep',
          tags: ['Find a professional', 'Exercise support'],
        },
        {
          title: 'Pinc & Steel Cancer Rehab',
          description: 'Specialised oncology physiotherapy and exercise physiology programs across Australia and New Zealand.',
          url: 'https://www.pincandsteel.com/',
          tags: ['Rehabilitation', 'Physiotherapy'],
        },
      ],
    },
    {
      category: 'Dietitians & Nutritional Support',
      items: [
        {
          title: 'Dietitians Australia - Find a Dietitian',
          description: 'Connect with an Accredited Practising Dietitian (APD), including dietitians with oncology nutrition experience.',
          url: 'https://dietitiansaustralia.org.au/find-an-apd',
          tags: ['Find a professional', 'Nutrition support'],
        },
        {
          title: 'Cancer Council - Nutrition Services',
          description: 'Current Cancer Council information for eating well, maintaining nutrition, and managing treatment-related eating problems.',
          url: 'https://connect.cancer.org.au/cancer-information/living-and-coping/nutrition-for-people-with-cancer',
          tags: ['Information', 'Nutrition'],
        },
      ],
    },
    {
      category: 'Mental Health & Emotional Support',
      items: [
        {
          title: 'Beyond Blue',
          description: 'Australian mental health information and support for anxiety, depression, and emotional wellbeing.',
          url: 'https://www.beyondblue.org.au/',
          tags: ['Mental health', 'Support'],
        },
        {
          title: 'Lifeline Australia',
          description: '24/7 crisis support for Australians experiencing emotional distress.',
          url: 'https://www.lifeline.org.au/',
          tags: ['Crisis support', '24/7 service'],
        },
        {
          title: 'Canteen',
          description: 'Support for young people aged 12-25 affected by cancer.',
          url: 'https://www.canteen.org.au/',
          tags: ['Youth support', 'Family'],
        },
      ],
    },
    {
      category: 'General Cancer Organisations',
      items: [
        {
          title: 'Cancer Council Australia',
          description: 'National cancer information, practical support, and links to state and territory Cancer Councils.',
          url: 'https://www.cancer.org.au/',
          tags: ['General support', 'Information'],
        },
        {
          title: 'Myeloma Australia',
          description: 'Specialist information, nurses, and community support for people living with myeloma.',
          url: 'https://myeloma.org.au/',
          tags: ['Specialist support', 'Nurses'],
        },
        {
          title: 'Breast Cancer Network Australia (BCNA)',
          description: 'Information, advocacy, and peer support for Australians affected by breast cancer.',
          url: 'https://www.bcna.org.au/',
          tags: ['Breast cancer', 'Support network'],
        },
        {
          title: 'Leukaemia Foundation',
          description: 'Support and information for people living with blood cancer, including leukaemia, lymphoma, and myeloma.',
          url: 'https://www.leukaemia.org.au/',
          tags: ['Blood cancer', 'Support'],
        },
      ],
    },
  ];

  const citations = [
    {
      category: 'Exercise & Physical Activity Guidance',
      sources: [
        {
          title: 'COSA Position Statement on Exercise in Cancer Care',
          description: 'Australian position statement supporting exercise as part of cancer care, with activity individualised to the person, their treatment, and current capacity.',
          url: 'https://www.cosa.org.au/groups/exercise-cancer-care/position-statement/',
        },
        {
          title: 'ESSA Consensus Statement - Exercise & Cancer',
          description: 'Professional guidance on individualising exercise for people affected by cancer, including aerobic and resistance activity.',
          url: 'https://www.essa.org.au/Public/Public/News/ESSA_Position_Statement_on_Exercise_and_Cancer.aspx',
        },
        {
          title: 'Cancer Council Australia - Cancer-Related Fatigue',
          description: 'Current Australian guidance explaining cancer-related fatigue and practical management approaches, including activity, pacing, nutrition, and clinical review when needed.',
          url: 'https://www.cancer.org.au/cancer-information/screening-tests-and-treatments/cancer-side-effects/fatigue',
        },
        {
          title: 'Cancer Council Australia - Exercise & Cancer',
          description: 'Patient-facing information about exercise during and after cancer treatment, with activity adjusted to symptoms, capacity, and advice from the treating team.',
          url: 'https://connect.cancer.org.au/cancer-information/living-and-coping/exercise-for-people-with-cancer',
        },
        {
          title: 'Myeloma Australia - Exercise Info Sheet',
          description: 'Myeloma-specific information about movement, supervision, and bone-health considerations.',
          url: 'https://myeloma.org.au/resources/exercise-and-myeloma/',
        },
      ],
    },
    {
      category: 'Nutrition & Dietetics Guidance',
      sources: [
        {
          title: 'Cancer Council Victoria - Nutrition for People Living with Cancer',
          description: 'Practical treatment-time nutrition information, including nourishing foods, maintaining intake, and managing common eating difficulties.',
          url: 'https://www.cancervic.org.au/get-support/nutrition-and-cancer',
        },
        {
          title: 'COSA Cancer-Related Malnutrition Toolkit',
          description: 'Clinical resources for recognising and managing cancer-related malnutrition and nutrition-impact symptoms.',
          url: 'https://www.cosa.org.au/groups/nutrition/malnutrition-toolkit/',
        },
        {
          title: 'ESPEN Practical Guideline: Clinical Nutrition in Cancer',
          description: 'Peer-reviewed clinical nutrition guidance covering energy, protein, and nutrition support during cancer care.',
          url: 'https://www.espen.org/guidelines-home/espen-guidelines',
        },
        {
          title: 'Peter MacCallum Cancer Centre Resources',
          description: 'Australian cancer nutrition information and practical resources for people experiencing treatment-related eating problems.',
          url: 'https://www.petermac.org/services/support-services/nutrition/nutrition-resources',
        },
      ],
    },
    {
      category: 'Movement, Rehabilitation & Safety',
      sources: [
        {
          title: 'Australian Physiotherapy Association (APA)',
          description: 'Professional physiotherapy information relevant to mobility, rehabilitation, symptom management, and recovery.',
          url: 'https://australian.physio/',
        },
        {
          title: 'Cancer Exercise Toolkit',
          description: 'Australian resources for adapting exercise to treatment effects, symptoms, functional capacity, and safety considerations.',
          url: 'https://cancerexercisetoolkit.org.au/',
        },
      ],
    },
    {
      category: 'Recent Research (2026)',
      sources: [
        {
          title: 'Dai et al. (2026) - Exercise Dose and Cancer-Related Fatigue',
          description: 'Systematic review and dose-response network meta-analysis in breast cancer survivors after primary treatment. It suggests fatigue benefit varies by exercise dose and baseline fatigue, but certainty is low to very low, so the findings should not be treated as fixed targets.',
          url: 'https://www.frontiersin.org/journals/public-health/articles/10.3389/fpubh.2026.1795975/full',
        },
      ],
    },
  ];

  const articles = [
    {
      title: 'Managing Cancer-Related Fatigue',
      description: 'Cancer Council Australia guidance on cancer-related fatigue, practical management, pacing, activity, and when to speak with your treatment team.',
      url: 'https://www.cancer.org.au/cancer-information/screening-tests-and-treatments/cancer-side-effects/fatigue',
    },
    {
      title: 'Exercise Safety for Myeloma',
      description: 'Myeloma-specific considerations for bone health, supervision, and safe movement.',
      url: 'https://myeloma.org.au/resources/exercise-and-myeloma/',
    },
    {
      title: 'Nutrition During Treatment',
      description: 'Practical information for appetite changes, nausea, taste changes, and maintaining nutrition during treatment.',
      url: 'https://www.cancervic.org.au/get-support/nutrition-and-cancer',
    },
    {
      title: 'Mental Health & Cancer',
      description: 'Information about the emotional impact of cancer and where to find psychological support in Australia.',
      url: 'https://www.beyondblue.org.au/the-facts/cancer-and-mental-health',
    },
  ];

  return (
    <div className="animate-fade-in space-y-10 pb-12">
      <header className="space-y-3">
        <h1 className="text-3xl font-bold text-foreground">Evidence &amp; Resources</h1>
        <p className="max-w-2xl text-muted-foreground">
          These are the Australian guidance, support services, and research sources used to inform Fit for Cancer&apos;s movement, nutrition, fatigue-support, and assistant content. We link to the source material so you can see where the information comes from and explore it in more detail.
        </p>
        <p className="text-xs text-muted-foreground">Evidence reviewed: August 2026</p>
      </header>

      <section aria-labelledby="support-orgs-heading" className="space-y-6">
        <div className="space-y-1">
          <h2 id="support-orgs-heading" className="text-lg font-semibold tracking-tight text-foreground">
            Support Organisations &amp; Community
          </h2>
          <p className="text-sm text-muted-foreground">Australian resources</p>
        </div>

        {supportResources.map((section) => (
          <div key={section.category} className="space-y-2">
            <h3 className="text-sm font-medium text-muted-foreground">{section.category}</h3>
            <ResourceList items={section.items.map((item) => ({ ...item, meta: item.tags.join(' · ') }))} />
          </div>
        ))}

        <p className="text-sm text-muted-foreground">
          Need Cancer Council support? Call{' '}
          <a
            href="tel:131120"
            className="font-medium text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Call Cancer Council on 1 3 1 1 2 0"
          >
            13 11 20
          </a>
        </p>
      </section>

      <div className="space-y-4">
      <div className="space-y-6">
        <CollapsibleCard
          title='Patient-Facing Summary: "Moving with Your Energy"'
        >
          <div className="prose prose-slate max-w-none">
            <p className="mb-6 text-muted-foreground">
              Cancer treatment can make energy unpredictable. The traffic-light system is a simple way to organise movement and food ideas around how you feel today, without pretending a single score can explain everything happening in your body.
            </p>

            <h3 className="mb-3 text-lg font-bold text-foreground">Why the Traffic Light System?</h3>
            <p className="mb-4 text-muted-foreground">
              You rate your fatigue from 0-10. Fit for Cancer uses that self-reported check-in to prioritise content with a matching effort level. You can update the score or view another zone whenever you want.
            </p>

            <ul className="mb-8 space-y-4">
              <li className="flex gap-3">
                <ZoneDot zone="green" label="" showLabel={false} className="mt-1.5" />
                <div>
                  <strong className="text-foreground">Green (Score 0-3):</strong>
                  <p className="text-muted-foreground">Lower fatigue today. The app surfaces more active movement and standard-prep food ideas.</p>
                </div>
              </li>
              <li className="flex gap-3">
                <ZoneDot zone="yellow" label="" showLabel={false} className="mt-1.5" />
                <div>
                  <strong className="text-foreground">Yellow (Score 4-6):</strong>
                  <p className="text-muted-foreground">Moderate fatigue. The emphasis shifts toward shorter movement, easier preparation, and conserving some energy for the rest of your day.</p>
                </div>
              </li>
              <li className="flex gap-3">
                <ZoneDot zone="red" label="" showLabel={false} className="mt-1.5" />
                <div>
                  <strong className="text-foreground">Red (Score 7-10):</strong>
                  <p className="text-muted-foreground">Higher fatigue. The app prioritises restorative or very low-effort movement and food options that require little preparation.</p>
                </div>
              </li>
            </ul>

            <h3 className="mb-3 text-lg font-bold text-foreground">What the system does:</h3>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="rounded-xl border bg-muted/60 border-transparent p-4">
                <h4 className="mb-2 font-bold text-foreground">Lower-effort first</h4>
                <p className="text-sm text-muted-foreground">When fatigue is high, lower-effort options are surfaced first rather than asking you to push through.</p>
              </div>
              <div className="rounded-xl border bg-muted/60 border-transparent p-4">
                <h4 className="mb-2 font-bold text-foreground">Treatment-aware nutrition</h4>
                <p className="text-sm text-muted-foreground">Recipe cards include practical side-effect notes and direct links to the guidance that informed them.</p>
              </div>
              <div className="rounded-xl border bg-muted/60 border-transparent p-4">
                <h4 className="mb-2 font-bold text-foreground">You stay in control</h4>
                <p className="text-sm text-muted-foreground">The score is a filter, not a verdict. You can change it, browse other zones, or choose an option that better matches how you feel.</p>
              </div>
            </div>
          </div>
        </CollapsibleCard>

        <CollapsibleCard
          title="How Fit for Cancer Uses Evidence"
        >
          <div className="prose prose-slate max-w-none">
            <p className="mb-6 italic text-muted-foreground">A technical overview for clinicians, allied health professionals, and anyone who wants to understand how the app translates evidence into content.</p>

            <h3 className="mb-3 text-lg font-bold text-foreground">Evidence translation, not clinical triage</h3>
            <p className="mb-6 text-muted-foreground">
              Fit for Cancer uses a simple 0-10 self-reported fatigue check-in to organise content into three effort bands. It does not use that score to diagnose a condition, determine clinical severity, or make treatment decisions.
            </p>

            <div className="space-y-6">
              <section>
                <h4 className="mb-2 flex items-center gap-2 font-bold text-foreground">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground">1</span>
                  Movement content
                </h4>
                <ul className="list-disc space-y-2 pl-10 text-muted-foreground">
                  <li>Movement ideas are grouped by relative effort, with lower-effort seated, supine, breathing, and mobility options prioritised on higher-fatigue days.</li>
                  <li>Published Australian exercise-oncology guidance informs the overall direction, while individual movement claims and safety notes are reviewed separately against their sources.</li>
                </ul>
              </section>

              <section>
                <h4 className="mb-2 flex items-center gap-2 font-bold text-foreground">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground">2</span>
                  Nutrition content
                </h4>
                <ul className="list-disc space-y-2 pl-10 text-muted-foreground">
                  <li>Food ideas are organised around preparation effort, protein and energy density, hydration, and common treatment-related eating difficulties.</li>
                  <li>Recipe cards include source links and treatment-side-effect notes where a food may not suit everyone, rather than presenting any recipe as a treatment.</li>
                </ul>
              </section>

              <section>
                <h4 className="mb-2 flex items-center gap-2 font-bold text-foreground">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground">3</span>
                  Safety boundaries
                </h4>
                <ul className="list-disc space-y-2 pl-10 text-muted-foreground">
                  <li>The app highlights situations where symptoms, bone-health concerns, treatment effects, or uncertainty should prompt input from the treating team or an appropriate allied health professional.</li>
                  <li>Evidence links are shown openly so users and clinicians can check the source material rather than relying on an unexplained recommendation.</li>
                </ul>
              </section>
            </div>
          </div>
        </CollapsibleCard>

        <CollapsibleCard
          title="Helpful Articles & Guides"
        >
          <ResourceList items={articles} />
        </CollapsibleCard>

        <CollapsibleCard
          id="privacy"
          title="Privacy & Sensitive Data Handling"
          forceOpen={location.hash === '#privacy'}
        >
          <div className="space-y-6 text-sm leading-7 text-muted-foreground">
            <section className="space-y-2">
              <p><strong className="text-foreground">1. No account required; core check-in data stays in your browser</strong></p>
              <p>Fit for Cancer does not require a user account. Your fatigue score and zone, cancer-type context, daily check-in flag, and Energy Bank history are stored in browser storage on this device rather than in a Fit for Cancer user database. Cancer-type context expires after 14 days. Energy Bank history keeps up to 30 check-ins until you clear it. Closing the browser does not necessarily remove this saved browser data.</p>
            </section>

            <section className="space-y-2">
              <p><strong className="text-foreground">2. ATHENA messages are processed by Google Gemini</strong></p>
              <p>When you use ATHENA, your message and the current check-in context needed to answer it are sent through Fit for Cancer&apos;s server endpoint to the Google Gemini API. The project uses a billing-enabled paid Gemini API service. Under Google&apos;s current paid-service data terms, prompts and responses are not used to improve Google products by default.</p>
              <p>Fit for Cancer configures Gemini API project logs for a 14-day retention period. These logs may be reviewed by the operator to evaluate ATHENA&apos;s quality and safety, troubleshoot problems, and improve how the assistant performs, and they can be deleted from project storage. Fit for Cancer does not attach a user account, name, or email address to an ATHENA request because the app does not collect those fields. Health information is still sensitive and is processed by an external AI provider, so avoid adding names, contact details, or other identifying information that is not needed for your question.</p>
              <p className="flex flex-wrap gap-x-4 gap-y-2">
                <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-link underline-offset-4 hover:underline">Gemini API terms <span className="sr-only">(opens in new tab)</span></a>
                <a href="https://ai.google.dev/gemini-api/docs/logs-policy" target="_blank" rel="noopener noreferrer" className="font-semibold text-link underline-offset-4 hover:underline">Gemini logging & retention <span className="sr-only">(opens in new tab)</span></a>
              </p>
            </section>

            <section className="space-y-2">
              <p><strong className="text-foreground">3. Voice dictation is switched off for now</strong></p>
              <p>Fit for Cancer&apos;s own microphone button is switched off while we make it work reliably on iPhone and iPad. Your phone or tablet keyboard&apos;s own dictation still works in the chat box, under your device maker&apos;s privacy terms.</p>
              <p>When our button returns, it will use the browser Web Speech interface for dictation. The app does not separately save an audio recording or upload an audio file to the Fit for Cancer backend. Whether speech recognition happens entirely on your device or uses a browser, operating-system, or provider service depends on the browser and device you are using, so it should not be described as guaranteed local-only processing.</p>
            </section>

            <section className="space-y-2">
              <p><strong className="text-foreground">4. Privacy-focused usage analytics</strong></p>
              <p>From September 2026, Fit for Cancer uses GoatCounter to understand which pages and features people use. Aggregate events include visits to Movement, Nutrition, Energy Bank and ATHENA, recipe opens, ATHENA message and check-in counts, and an optional cancer category when you explicitly select one.</p>
              <p>We do not send fatigue scores or zones, Energy Bank history, Quick Notes, ATHENA conversation content, or other treatment context to GoatCounter. A cancer category recognised from free-text chat is not sent to analytics.</p>
              <p className="flex flex-wrap gap-x-4 gap-y-2">
                <a href="https://www.goatcounter.com/help/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-link underline-offset-4 hover:underline">GoatCounter privacy <span className="sr-only">(opens in new tab)</span></a>
              </p>
            </section>

            <section className="space-y-2">
              <p><strong className="text-foreground">5. Data minimisation</strong></p>
              <p>Health-related information deserves extra care. Fit for Cancer is designed to ask for only the context needed to organise its content and generate an assistant response, and to keep the core check-in history in your browser. This disclosure is intended to explain the app&apos;s actual data flow clearly rather than make a broad claim about legal or regulatory status.</p>
            </section>

            <div className="rounded-xl bg-muted/60 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-muted-foreground" aria-live="polite">
                  {hasClearedSavedData
                    ? clearIncomplete
                      ? 'Cleared in this tab. Your browser blocked part of the clear, so close any other open Fit for Cancer tabs to finish clearing them.'
                      : 'Saved browser data cleared.'
                    : 'Clear your saved fatigue score and zone, cancer-type context, daily check-in flag, and Energy Bank history from this browser.'}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 px-4"
                  onClick={handleClearSavedData}
                  disabled={hasClearedSavedData}
                >
                  {hasClearedSavedData ? 'Saved Data Cleared' : 'Clear Saved Browser Data'}
                </Button>
              </div>
            </div>
          </div>
        </CollapsibleCard>
      </div>
      </div>

      {citations.map((section) => (
        <section key={section.category} className="space-y-2">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">{section.category}</h2>
          <ResourceList items={section.sources} />
        </section>
      ))}

      <section aria-labelledby="about-information-heading" className="space-y-3 rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">
        <h2 id="about-information-heading" className="text-sm font-semibold text-foreground">
          About this information
        </h2>
        <p className="leading-relaxed">
          <strong>Using Fit for Cancer:</strong> This app provides evidence-informed self-management support. Your fatigue check-in helps organise content by your current energy; it is not a diagnosis, clinical triage tool, or treatment prescription. If you develop new or worsening symptoms, or are unsure what is safe for you, contact your treating team.
        </p>
        <h3 className="pt-1 font-medium text-foreground">Using Fit for Cancer safely</h3>
        <p className="leading-relaxed">
          Fit for Cancer is an evidence-informed support tool, not a replacement for individualised medical, exercise physiology, physiotherapy, or dietetic care. Use the ideas here alongside the advice you receive from your treating team.
        </p>
        <p className="leading-relaxed">
          If something feels wrong, symptoms are new or worsening, or your treatment team has given you specific restrictions, follow their advice and seek appropriate clinical support rather than relying on the app.
        </p>
      </section>

      <SupportThisApp />
    </div>
  );
};

export default Resources;
