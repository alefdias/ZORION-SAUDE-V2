export function numeroOuNaN(valor) {
  if (valor === null || valor === undefined || String(valor).trim() === "") {
    return NaN;
  }
  const numero = Number(String(valor).replace(",", "."));
  return Number.isFinite(numero) ? numero : NaN;
}

export function alertasDoSinal(sinal = {}) {
  const alertas = [];
  const fc = numeroOuNaN(sinal.frequencia_cardiaca);
  const temp = numeroOuNaN(sinal.temperatura);
  const sat = numeroOuNaN(sinal.saturacao_o2);
  const glicemia = numeroOuNaN(sinal.glicemia_capilar);
  const dor = numeroOuNaN(sinal.dor_eva);
  const pa = String(sinal.pressao_arterial || "");
  const sistolica = numeroOuNaN(pa.split("/")[0]);

  if (Number.isFinite(temp) && (temp >= 37.8 || temp <= 35)) {
    alertas.push(temp >= 37.8 ? "Febre" : "Hipotermia");
  }
  if (Number.isFinite(fc) && (fc > 100 || fc < 50)) {
    alertas.push(fc > 100 ? "Taquicardia" : "Bradicardia");
  }
  if (Number.isFinite(sat) && sat < 92) alertas.push("SatO₂ baixa");
  if (Number.isFinite(sistolica) && (sistolica > 160 || sistolica < 90)) {
    alertas.push("PA alterada");
  }
  if (Number.isFinite(glicemia) && (glicemia > 250 || glicemia < 70)) {
    alertas.push(glicemia > 250 ? "Hiperglicemia" : "Hipoglicemia");
  }
  if (Number.isFinite(dor) && dor >= 7) alertas.push("Dor intensa");
  return alertas;
}

export function calcularBalanco(registros = []) {
  const lista = Array.isArray(registros) ? registros : [];
  const entradas = lista
    .filter((item) => item.tipo === "entrada")
    .reduce((total, item) => total + Number(item.volume_ml || 0), 0);
  const saidas = lista
    .filter((item) => item.tipo === "saida")
    .reduce((total, item) => total + Number(item.volume_ml || 0), 0);
  return { entradas, saidas, saldo: entradas - saidas };
}

export function ultimoSinal(sinais = [], pacienteId) {
  return (Array.isArray(sinais) ? sinais : [])
    .filter(
      (sinal) =>
        !sinal.deleted_at &&
        String(sinal.paciente_id) === String(pacienteId)
    )
    .sort((a, b) => String(b.data_hora).localeCompare(String(a.data_hora)))[0];
}
