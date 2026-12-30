import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import HomePage from './pages/HomePage';
import EditionPage from './pages/EditionPage';
import StoryPage from './pages/StoryPage';
import ArchivePage from './pages/ArchivePage';
import NewsroomPage from './pages/NewsroomPage';
import NotFoundPage from './pages/NotFoundPage';

function RouteEffects() {
  const location = useLocation();
  useEffect(() => {
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        // Let the page paint first, then jump to the referenced story/card.
        const timer = window.setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        return () => window.clearTimeout(timer);
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    return undefined;
  }, [location.pathname, location.hash]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <RouteEffects />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/edition/:date" element={<EditionPage />} />
        <Route path="/story/:storyId" element={<StoryPage />} />
        <Route path="/archive" element={<ArchivePage />} />
        <Route path="/newsroom" element={<NewsroomPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
