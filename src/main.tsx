import React from "react";
import ReactDOM from "react-dom/client";
import "./app/styles/theme.css";
import "./app/styles/global.css";
import { AppBootstrap } from "./app/bootstrap/AppBootstrap";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppBootstrap />
  </React.StrictMode>
);
