import React from 'react';
import { Link } from 'react-router-dom';
import { buttonVariants } from '@/components/ui/button';

const KO_FI_URL = 'https://ko-fi.com/fitforcancer';

const SupportPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-10 sm:px-6 animate-fade-in">
      <header className="space-y-4">
        <h1 className="text-3xl font-bold text-slate-900">Support Fit For Cancer</h1>
        <p className="text-lg font-semibold leading-relaxed text-slate-700">
          Fit For Cancer is free, and I want it to stay that way.
        </p>
      </header>

      <div className="space-y-5 text-base leading-7 text-slate-700">
        <p>
          There are no subscriptions, ads or paid features. If Fit For Cancer has been useful to you, or you simply want to help keep it available for someone else, you can contribute a few dollars through Ko-fi.
        </p>
        <p>
          Contributions help cover hosting and AI usage as more people use the app.
        </p>
        <p>
          There is no expectation to donate. If you are dealing with cancer yourself, please just use the app. That is what it is here for.
        </p>
      </div>

      <section className="rounded-xl border border-border bg-card p-6">
        <div className="space-y-4">
          <div>
            <h2 className="font-bold text-foreground">Support through Ko-fi</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Ko-fi keeps support for Fit For Cancer separate from my other work and gives people a simple way to chip in without creating an account inside the app.
            </p>
          </div>
          <a
            href={KO_FI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ className: 'min-h-11 px-5' })}
          >
            Support on Ko-fi
            <span className="sr-only"> (opens in new tab)</span>
          </a>
        </div>
      </section>

      <p className="text-sm leading-6 text-slate-500">
        Want to know why the app exists?{' '}
        <Link
          to="/about"
          className="font-semibold text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Read the story behind Fit For Cancer.
        </Link>
      </p>
    </div>
  );
};

export default SupportPage;
