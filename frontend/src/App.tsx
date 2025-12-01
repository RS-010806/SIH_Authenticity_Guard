import { useEffect, useState } from "react";
import { Layout } from "./components/Layout";
import { EligibilityForm } from "./components/EligibilityForm";
import { VerificationSummary } from "./components/VerificationSummary";
import { fetchReferenceStats } from "./services/api";

function App() {
  const [stats, setStats] = useState<Record<string, number>>();

  useEffect(() => {
    fetchReferenceStats()
      .then(setStats)
      .catch(() => setStats(undefined));
  }, []);

  return (
    <Layout>
      <div className="grid lg:grid-cols-[3fr,2fr] gap-6">
        <EligibilityForm referenceStats={stats} />
        <VerificationSummary />
      </div>
    </Layout>
  );
}

export default App;

