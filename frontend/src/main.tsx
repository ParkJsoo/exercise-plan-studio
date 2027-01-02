import { createRoot } from 'react-dom/client';
import './style.css';
import './studio/studio.css';
import './studio/system.css';
import { PersonalHome } from './studio/personal/PersonalHome';

createRoot(document.getElementById('root')!).render(<PersonalHome/>);
