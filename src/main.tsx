import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { FleetProvider } from "./data/FleetContext.tsx";
import { OperationsProvider } from "./data/OperationsContext.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FleetProvider>
      <OperationsProvider>
        <App />
      </OperationsProvider>
    </FleetProvider>
  </StrictMode>,
);
