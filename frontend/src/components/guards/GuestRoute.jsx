import React from "react";
import { Outlet } from "react-router-dom";

export const GuestRoute = () => {
  // Allows users to freely access Login and Auth screens whenever they choose
  return <Outlet />;
};
