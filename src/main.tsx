import React from "react";
import ReactDOM from "react-dom/client";
import "./app/styles/theme.css";
import "./app/styles/global.css";
import { initUITheme } from "./app/providers/uiTheme";
import { stripTempKeyFromUrl } from "./app/bootstrap/stripTempKey";
import { AppBootstrap } from "./app/bootstrap/AppBootstrap";

initUITheme();
stripTempKeyFromUrl();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppBootstrap />
  </React.StrictMode>
);
