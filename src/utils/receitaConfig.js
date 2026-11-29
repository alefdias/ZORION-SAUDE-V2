const STORAGE_KEY = "zorion_receita_header_config";

export const DEFAULT_RECEITA_HEADER = {
  logoDataUrl: "",
  governo: "GOVERNO DO ESTADO DE SÃO PAULO",
  secretaria: "SECRETARIA DE ESTADO DA SAÚDE",
  unidade: "CAIS CLEMENTE FERREIRA DE LINS",
  governador: "Gestão Governador Tarcísio de Freitas",
  cnes: "2081725",
  endereco: "Estrada Lins-Guaiçara, S/N – KM 04 · CEP 16400-970 · Lins/SP · Tel: (14) 3533-1600",
  rodape: "Receituário Hospitalar · CAIS Clemente Ferreira de Lins — Válido com assinatura e carimbo do médico prescritor.",
};

export const DEFAULT_SP_LOGO_PATH = "/governo-sp-logo.svg";

export function getReceitaHeaderConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RECEITA_HEADER };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_RECEITA_HEADER };
    // Atualiza automaticamente se ainda estiver com o placeholder genérico anterior
    const isOldPlaceholder =
      parsed.unidade === "HOSPITAL ESTADUAL — ZORION SAÚDE" && !parsed.cnes && !parsed.endereco;
    if (isOldPlaceholder) {
      return {
        ...DEFAULT_RECEITA_HEADER,
        logoDataUrl: parsed.logoDataUrl || "",
      };
    }
    return {
      ...DEFAULT_RECEITA_HEADER,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_RECEITA_HEADER };
  }
}

export function saveReceitaHeaderConfig(config) {
  const merged = {
    ...DEFAULT_RECEITA_HEADER,
    ...(config && typeof config === "object" ? config : {}),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch (err) {
    console.warn("Erro ao salvar configuração da receita:", err);
  }
  return merged;
}

export function resetReceitaHeaderConfig() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return { ...DEFAULT_RECEITA_HEADER };
}

export function getReceitaLogoSrc(config) {
  if (config?.logoDataUrl) return config.logoDataUrl;
  return DEFAULT_SP_LOGO_PATH;
}

