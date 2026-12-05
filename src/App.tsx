import { AuthProvider, useAuth } from './context/AuthContext';
import { TimerProvider } from './context/TimerContext';
import { AuthScreen } from './components/AuthScreen';
import { AppShell } from './components/AppShell';
import { Toast } from './components/Toast';

/** Без входа показываем форму; после входа — приложение с данными текущего пользователя. */
function Root() {
  const { user } = useAuth();

  if (!user) return <AuthScreen />;

  return (
    // key по userId: при смене пользователя состояние таймеров перечитывается из его ключей.
    <TimerProvider key={user.id} userId={user.id}>
      <AppShell />
      <Toast />
    </TimerProvider>
  );
}

function App() {
  return (
    <AuthProvider>
      <Root />
    </AuthProvider>
  );
}

export default App;
