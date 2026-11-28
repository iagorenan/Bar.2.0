import { Card } from "@/components/ui/card";
import { Chart } from "@/components/ui/chart";
import { useState, useEffect } from "react";

export function KPIs() {
  const [stats, setStats] = useState({
    totalOrders: 0,
    totalRevenue: 0,
    activeTables: 0,
    newCustomers: 0,
  });

  useEffect(() => {
    fetch("/api/dashboard/stats")
      .then((r) => r.json())
      .then(setStats)
      .catch(() => setStats({ totalOrders: 0, totalRevenue: 0, activeTables: 0, newCustomers: 0 }));
  }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <Card>
        <h3 className="text-sm text-muted-foreground mb-2">Pedidos Totais</h3>
        <p className="text-2xl font-bold">{stats.totalOrders}</p>
        <Chart data={[stats.totalOrders, 0, 0, 0]} labels={["Hoje", "Esta Semana", "Este Mês", "Total"]} />
      </Card>

      <Card>
        <h3 className="text-sm text-muted-foreground mb-2">Faturamento</h3>
        <p className="text-2xl font-bold">R$ {stats.totalRevenue.toLocaleString()}</p>
        <Chart data={[stats.totalRevenue, 0, 0, 0]} labels={["Hoje", "Esta Semana", "Este Mês", "Total"] } />
      </Card>

      <Card>
        <h3 className="text-sm text-muted-foreground mb-2">Mesas Ativas</h3>
        <p className="text-2xl font-bold">{stats.activeTables}</p>
        <Chart data={[stats.activeTables, 0, 0, 0]} labels={["Ocupadas", "Disponíveis", "Reservadas", "Total"] } />
      </Card>

      <Card>
        <h3 className="text-sm text-muted-foreground mb-2">Novos Clientes</h3>
        <p className="text-2xl font-bold">{stats.newCustomers}</p>
        <Chart data={[stats.newCustomers, 0, 0, 0]} labels={["Hoje", "Esta Semana", "Este Mês", "Total"] } />
      </Card>
    </div>
  );
}