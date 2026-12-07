import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { MenuStoreProvider } from './context/MenuStoreContext';
import Menu from './pages/Menu';
import CategoryPage from './pages/CategoryPage';
import TrackOrder from './pages/TrackOrder';
import Kitchen from './pages/Kitchen';
import Admin from './pages/Admin';
import PitchDeck from './pages/PitchDeck';

function CustomerMenuLayout() {
  return (
    <MenuStoreProvider>
      <Outlet />
    </MenuStoreProvider>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<CustomerMenuLayout />}>
          <Route path="/menu" element={<Menu />} />
          <Route path="/menu/category/:slug" element={<CategoryPage />} />
        </Route>
        <Route path="/track/:orderId" element={<TrackOrder />} />
        <Route path="/kitchen" element={<Kitchen />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/pitch-deck" element={<PitchDeck />} />
        <Route path="/pitch" element={<Navigate to="/pitch-deck" replace />} />
        <Route path="/" element={<Navigate to="/menu" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
