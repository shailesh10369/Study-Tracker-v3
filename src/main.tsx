import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource-variable/manrope';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/orbitron';
import './index.css';
import './design.css';
import '@fontsource-variable/outfit';
import './interactions.css';
import { CardLighting } from '@/features/theme/CardLighting';
import App from './App';
import { EmailLink } from '@/features/auth/EmailLink';
import { ThemeProvider } from '@/features/theme/ThemeProvider';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <CardLighting />
      <MotionConfig reducedMotion="user">
        <EmailLink><App /></EmailLink>
      </MotionConfig>
    </ThemeProvider>
  </StrictMode>,
);
