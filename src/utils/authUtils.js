import { autenticarUsuario } from "@/api/db";

/**
 * Retorna os dados do usuário atualmente logado na aplicação
 */
export function getActiveUser() {
  try {
    const raw = sessionStorage.getItem("zorion_active_user") || localStorage.getItem("pharma_user");
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn("Erro ao obter usuário ativo da sessão:", e);
  }
  return null;
}

/**
 * Valida se a senha digitada corresponde à senha do próprio usuário logado.
 * A conferência é feita no banco; o cliente nunca recebe a senha.
 *
 * @param {string} inputSenha Senha digitada
 * @returns {Promise<boolean>} Verdadeiro se a senha for válida
 */
export async function validarSenhaUsuario(inputSenha) {
  const input = (inputSenha || "").trim();
  if (!input) return false;

  const currentUser = getActiveUser();
  if (!currentUser) return false;

  const termo =
    currentUser.login ||
    currentUser.username ||
    currentUser.matricula ||
    currentUser.matriculaEmpresa;
  if (!termo) return false;

  try {
    const autenticado = await autenticarUsuario(termo, input);
    if (!autenticado) return false;
    if (currentUser.id && String(autenticado.id) !== String(currentUser.id)) {
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Falha ao validar senha no servidor:", err);
    return false;
  }
}
