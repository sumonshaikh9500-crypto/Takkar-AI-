import { AuthProvider } from '@/contexts/AuthContext';
import Shell from '@/components/Shell';

function Root() {
  // बिना लॉग-इन या पासवर्ड के सीधे TAKKAR AI मुख्य स्क्रीन खोलें
  return <Shell />;
}

export default function App() {
  return (
    <AuthProvider>
      <Root />
    </AuthProvider>
  );
}
