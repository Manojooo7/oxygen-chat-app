import { Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '@/components/theme-provider';
import { SessionProvider } from '@/contexts/SessionContext';
import { AppConfigProvider } from '@/contexts/AppConfigContext';
import { Toaster } from 'sonner';
import RootLayout from '@/layouts/RootLayout';
import ChatLayout from '@/layouts/ChatLayout';
import NewChatPage from '@/pages/NewChatPage';
import ChatPage from '@/pages/ChatPage';

function App() {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <SessionProvider>
        <AppConfigProvider>
          {/* Oxygen (ISS-11): DataStreamProvider used to wrap these; unused,
              see components/data-stream-provider.tsx. */}
          <Toaster position="top-center" />
          <Routes>
            <Route path="/" element={<RootLayout />}>
              <Route element={<ChatLayout />}>
                <Route index element={<NewChatPage />} />
                <Route path="chat/:id" element={<ChatPage />} />
              </Route>
            </Route>
          </Routes>
        </AppConfigProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}

export default App;
