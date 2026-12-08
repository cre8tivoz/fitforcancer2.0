
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Recipe } from '../types';
import { Clock, ChefHat, Info, ExternalLink, ArrowRight } from 'lucide-react';
import { trackNutritionRecipeOpened } from '../utils/analytics';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import RecipeDetailContent from './detail/RecipeDetailContent';

interface NutritionCardProps {
  recipe: Recipe;
}

const NutritionCard: React.FC<NutritionCardProps> = ({ recipe }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  const openRecipe = () => {
    trackNutritionRecipeOpened(recipe.id);
    setIsModalOpen(true);
  };

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    if (isModalOpen) {
      window.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [isModalOpen]);

  // Focus moves into the dialog when it opens, and back to "View recipe" only
  // after the person closes it: never on first render or while filtering.
  const wasModalOpenRef = useRef(false);
  useEffect(() => {
    if (isModalOpen) {
      modalRef.current?.focus();
    } else if (wasModalOpenRef.current) {
      triggerRef.current?.focus();
    }
    wasModalOpenRef.current = isModalOpen;
  }, [isModalOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !modalRef.current) return;

    const focusableElements = modalRef.current.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusableElements.length === 0) return;
    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;
    // Straight after opening, focus is on the dialog itself: treat that like
    // the first element so Shift+Tab can't escape behind the dialog.
    const onDialog = document.activeElement === modalRef.current;

    if (e.shiftKey) {
      if (onDialog || document.activeElement === firstElement) {
        lastElement.focus();
        e.preventDefault();
      }
    } else if (document.activeElement === lastElement) {
      firstElement.focus();
      e.preventDefault();
    }
  };

  return (
    <>
      <motion.article
        whileHover={prefersReducedMotion ? undefined : { y: -2 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow duration-200 hover:shadow-md"
      >
        <div className="relative overflow-hidden h-48 bg-slate-50">
          <img
            src={recipe.imageUrl}
            alt={recipe.title}
            className="h-full w-full object-cover object-center transition-transform duration-200 motion-safe:group-hover:scale-[1.015] motion-reduce:transform-none"
            referrerPolicy="no-referrer"
          />
        </div>

        <div className="p-5 flex flex-col flex-1">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider bg-[color:var(--color-brand-lime)]/20 text-[color:var(--color-brand-ink)] rounded-full border border-[color:var(--color-brand-lime)]/40">
              {recipe.category}
            </span>
            <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 rounded-full border border-slate-200">
              {recipe.fatigueZone}
            </span>
          </div>

          <h3 className="mb-2 text-lg font-bold leading-tight text-slate-900">{recipe.title}</h3>
          <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>Prep: {recipe.prepTime}</span>
            </div>
            <div className="flex items-center gap-1">
              <ChefHat className="h-3 w-3" aria-hidden="true" />
              <span>Cook: {recipe.cookTime}</span>
            </div>
          </div>

          <div className="mb-4 flex-1">
            <div className="flex items-center gap-1.5 mb-2 text-slate-400">
              <Info className="w-3.5 h-3.5" />
              <h4 className="text-[10px] font-bold uppercase tracking-widest">Why it may help</h4>
            </div>
            <p className="text-xs text-slate-600 font-medium line-clamp-2 mb-3">
              {recipe.nutritionalBenefit}
            </p>

            <div className="flex items-center gap-1.5 mb-2 text-slate-400">
              <ChefHat className="w-3.5 h-3.5" />
              <h4 className="text-[10px] font-bold uppercase tracking-widest">Key Ingredients</h4>
            </div>
            <p className="text-xs text-slate-500 line-clamp-1 italic">
              {recipe.ingredients.slice(0, 3).join(', ')}{recipe.ingredients.length > 3 ? '...' : ''}
            </p>
          </div>

          <motion.button
            ref={triggerRef}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="group/cta flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-lime px-4 py-3 text-sm font-bold text-brand-ink shadow-sm shadow-brand-lime/20 transition-colors duration-200 hover:bg-brand-lime/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2"
            onClick={openRecipe}
            aria-haspopup="dialog"
            aria-expanded={isModalOpen}
          >
            <span>View Recipe</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 motion-safe:group-hover/cta:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
          </motion.button>

          {recipe.citation && (
            recipe.sourceUrl ? (
              <a
                href={recipe.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 hover:text-brand-lime"
                aria-label={`Open source for ${recipe.title} (opens in new tab)`}
              >
                {recipe.citation}
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            ) : (
              <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                {recipe.citation}
              </p>
            )
          )}
        </div>
      </motion.article>

      <AnimatePresence>
        {isModalOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
            onKeyDown={handleKeyDown}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setIsModalOpen(false)}
              aria-hidden="true"
            />

            <motion.div
              ref={modalRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby={`recipe-title-${recipe.id}`}
              aria-describedby={`recipe-benefit-${recipe.id}`}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 8 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl outline-none"
            >
              <RecipeDetailContent
                recipe={recipe}
                titleId={`recipe-title-${recipe.id}`}
                benefitId={`recipe-benefit-${recipe.id}`}
                onClose={() => setIsModalOpen(false)}
                closeLabel="Close modal"
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default NutritionCard;
