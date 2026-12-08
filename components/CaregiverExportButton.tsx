import React from 'react';
import { Button } from '@/components/ui/button';
import { generateCaregiverPdf } from '../utils/caregiverPdf';
import { usePdfGenerating } from '../hooks/usePdfGenerating';

interface CaregiverExportButtonProps {
  currentFatigueScore: number | null;
}

const CaregiverExportButton: React.FC<CaregiverExportButtonProps> = ({ currentFatigueScore }) => {
  const { generating, handleGenerate } = usePdfGenerating({
    onGenerate: () => generateCaregiverPdf(currentFatigueScore),
  });

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleGenerate}
      disabled={generating}
      className="min-h-11 px-4 sm:min-h-9"
      aria-label="Export caregiver summary PDF"
    >
      {generating ? 'Generating…' : 'Caregiver PDF'}
    </Button>
  );
};

export default CaregiverExportButton;
