import React from 'react';
import { Link } from 'react-router-dom';

const SupportThisApp: React.FC = () => {
  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <div className="flex items-start gap-3">
        <div className="space-y-2">
          <h2 className="text-lg font-bold tracking-tight text-foreground">Support Fit For Cancer</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Fit For Cancer is free. If you would like to help keep it running, contributions help cover hosting and AI usage as more people use the app.
          </p>
          <Link
            to="/support"
            className="inline-flex min-h-11 items-center text-sm font-semibold rounded-sm text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Find out more or support the app →
          </Link>
        </div>
      </div>
    </section>
  );
};

export default SupportThisApp;
