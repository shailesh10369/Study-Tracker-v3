import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { methods, another } from '@/features/subjects/mental';
import { parseAnswer } from '@/features/subjects/drill';

function Lesson({ index }: { index: number }) {
  const method = methods[index];
  const [sample, setSample] = useState(() => method.example(46 + index));
  const [step, setStep] = useState(0);
  const [trying, setTrying] = useState(false);
  const [entry, setEntry] = useState('');
  const [correct, setCorrect] = useState<boolean>();
  const finished = step > sample.steps.length;
  function practise() {
    setSample(another(method, sample.question));
    setStep(0);
    setTrying(true);
    setCorrect(undefined);
    setEntry('');
  }
  return (
    <article className="min-w-0 rounded-xl border border-line p-4 space-y-3">
      <h3 className="text-sm font-semibold">{method.title}</h3>
      <p className="font-mono text-xl text-accent">{sample.question}</p>
      <p className="text-sm text-muted">{method.tip}</p>
      {trying && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setCorrect(parseAnswer(entry) === sample.answer);
          }}
        >
          <input
            inputMode="decimal"
            aria-label={'Answer for ' + method.title}
            value={entry}
            required
            className="lab-control min-w-0 flex-1"
            onChange={(e) => {
              setEntry(e.target.value);
              setCorrect(undefined);
            }}
          />
          <button className="lab-action">Check</button>
          {correct !== undefined && (
            <p role="status" className={'w-full text-sm ' + (correct ? 'text-success' : 'text-danger')}>
              {correct ? 'Correct!' : 'Try again or reveal the steps.'}
            </p>
          )}
        </form>
      )}
      {sample.steps.slice(0, step).map((s, i) => (
        <motion.p
          key={i}
          className="font-mono text-sm"
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
        >
          {s}
        </motion.p>
      ))}
      {finished && (
        <motion.p
          className="font-mono font-semibold text-success"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          {index >= 14 ? '≈' : '='} {sample.answer}
        </motion.p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="lab-control" onClick={() => setStep(finished ? 0 : step + 1)}>
          {finished ? 'Reset' : step === 0 ? 'Steps' : step === sample.steps.length ? 'Answer' : 'Next'}
          {finished ? <RefreshCw size={14} /> : <ArrowRight size={14} />}
        </button>
        <button className="lab-control" onClick={practise}>
          {trying ? 'Another' : 'Try yourself'}
        </button>
      </div>
    </article>
  );
}
export default function MentalMaths() {
  return (
    <div className="formula-grid">
      {methods.map((m, i) => (
        <Lesson key={m.title} index={i} />
      ))}
    </div>
  );
}
