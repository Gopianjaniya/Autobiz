import React, { useEffect } from "react";
import { RouterProvider } from "react-router-dom";
import { router } from "./router.jsx";
import { AuthBootstrap } from "./AuthBootstrap.jsx";
import { useUIStore, applyThemeClass } from "../store/uiStore.js";

export const App = () => {
  const theme = useUIStore((s) => s.theme);

  useEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  return (
    <AuthBootstrap>
      <RouterProvider router={router} />
    </AuthBootstrap>
  );
};

export default App;
