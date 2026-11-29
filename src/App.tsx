import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import Dashboard from './pages/Dashboard';
import { CategoryPage, LibraryPage } from './pages/Library';
import NotFound from './pages/NotFound';
import SimulationPage from './pages/SimulationPage';

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/library/:categoryId" element={<CategoryPage />} />
        <Route path="/sim/:simId" element={<SimulationPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AppShell>
  );
}
