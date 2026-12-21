import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { TimerController } from '@/features/timer/useTimer';

export function ResetTimerButton({ timer, className }: { timer: TimerController; className?: string }) {
  return (
    <Dialog key={timer.state?.started_at ?? 'idle'}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={className}
          disabled={timer.isIdle || timer.isBusy}
          loading={timer.pendingAction === 'reset'}
          title="Reset timer"
          aria-label="Reset timer"
        >
          {timer.pendingAction !== 'reset' && <RotateCcw size={17} />}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogTitle>Reset timer?</DialogTitle>
        <DialogDescription>
          This discards the elapsed time for this timer. Saved study sessions stay unchanged.
        </DialogDescription>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="danger" disabled={timer.isBusy} onClick={() => void timer.reset()}>
              <RotateCcw size={15} /> Reset
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
