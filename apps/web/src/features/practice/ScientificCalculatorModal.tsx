import { useState } from 'react';
import { Icon } from '../../app/components/ui';
import { Modal } from '../../components/ui/Modal';
import {
  applyCalculatorInput,
  INITIAL_CALCULATOR_STATE,
  type CalculatorState,
} from './practice-utils';

export interface ScientificCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const KEYPAD_BUTTONS = [
  'C',
  '(',
  ')',
  '÷',
  '7',
  '8',
  '9',
  '×',
  '4',
  '5',
  '6',
  '-',
  '1',
  '2',
  '3',
  '+',
  '0',
  '.',
  '√',
  '=',
] as const;

export function ScientificCalculatorModal({
  isOpen,
  onClose,
}: ScientificCalculatorModalProps) {
  const [calcState, setCalcState] = useState<CalculatorState>(
    INITIAL_CALCULATOR_STATE,
  );

  const handleInput = (char: string) => {
    setCalcState((prev) => applyCalculatorInput(prev, char));
  };

  return (
    <Modal
      ariaLabel="Scientific Utility Calculator"
      containerClassName="w-full max-w-xs"
      isOpen={isOpen}
      onClose={onClose}
    >
      <div className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between pb-1 border-b border-[#f1f5f9]">
          <div className="flex items-center space-x-1.5 font-serif font-bold text-sm text-[#0f172a]">
            <Icon name="calculator" size={16} />
            <span>Scientific Utility</span>
          </div>
          <button
            aria-label="Close Calculator"
            className="p-1 rounded hover:bg-[#f1f5f9] text-[#64748b] hover:text-[#0f172a] transition-colors"
            onClick={onClose}
            type="button"
          >
            <Icon name="close" size={14} />
          </button>
        </div>

        {/* Display screen */}
        <div className="bg-[#f8fafc] rounded-lg p-3 text-right flex flex-col justify-end min-h-[64px] border border-[#e2e8f0]">
          <div className="text-[10px] font-mono text-[#64748b] h-4 truncate">
            {calcState.expression || ' '}
          </div>
          <div className="text-xl font-mono font-bold text-[#0f172a] tabular-nums truncate">
            {calcState.display}
          </div>
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-4 gap-1.5 font-mono text-xs">
          {KEYPAD_BUTTONS.map((btn) => {
            let btnColor = 'bg-[#f8fafc] text-[#0f172a] hover:bg-[#f1f5f9]';
            if (btn === 'C') {
              btnColor =
                'bg-[#fee2e2] text-[#991b1b] hover:bg-[#fecaca] font-bold';
            } else if (btn === '=') {
              btnColor =
                'bg-[#3157d5] text-white hover:bg-[#2544ab] font-bold shadow-sm';
            } else if (['÷', '×', '-', '+'].includes(btn)) {
              btnColor =
                'bg-[#eef2ff] text-[#3157d5] hover:bg-[#e0e7ff] font-bold';
            }

            return (
              <button
                aria-label={`calc-btn-${btn}`}
                className={`p-2.5 rounded-md border border-[#e2e8f0] transition-colors active:scale-95 ${btnColor}`}
                key={btn}
                onClick={() => handleInput(btn)}
                type="button"
              >
                {btn}
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
