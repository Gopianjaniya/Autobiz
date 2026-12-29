import React from "react";
import { Outlet } from "react-router-dom";

export const AuthLayout = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas text-ink-text p-4 sm:p-6 lg:p-8 font-sans selection:bg-accentSoft selection:text-ink-text">
      <div className="relative w-full max-w-4xl z-10 my-auto">
        <Outlet />
      </div>
    </div>
  );
};

export default AuthLayout;
