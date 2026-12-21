import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {MapPreview} from './visual/RouteMap';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {new URLSearchParams(window.location.search).has('mapa')?<MapPreview/>:<App />}
  </StrictMode>
);
