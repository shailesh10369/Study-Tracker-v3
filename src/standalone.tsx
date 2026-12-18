import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource-variable/manrope';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/orbitron';
import '@fontsource-variable/outfit';
import './index.css';
import './interactions.css';
import Practice from './Practice';
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <Practice />
  </MotionConfig>,
);
