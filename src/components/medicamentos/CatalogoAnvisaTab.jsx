import { Fragment, useMemo, useState } from "react";
import catalogoAnvisa from "@/data/catalogoAnvisa.json";
import { normalizeSearch } from "@/utils/searchUtils";
import { formatarCodigoMedicamento } from "@/utils/medicamentoUtils";
import {
  agruparCatalogo,
  codigoCanonico,
  normalizarConcentracao,
  normalizarTexto,
} from "@/utils/catalogoAnvisaUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  Plus,
  Search,
  Syringe,
} from "lucide-react";

const PAGE_SIZE = 50;

function chaveExistente(nome, concentracao, apresentacao) {
  return [
    normalizarTexto(nome),
    normalizarConcentracao(concentracao),
    normalizarTexto(apresentacao),
  ].join("|");
}

function BadgeCodigo({ codigo }) {
  return (
    <Badge
      variant="outline"
      className="font-mono text-[11px] font-bold bg-slate-50 text-slate-700 border-slate-200"
    >
      {formatarCodigoMedicamento(codigo) || "—"}
    </Badge>
  );
}

function SelosClassificacao({ flags }) {
  const temSelo = flags.m || flags.p || flags.b || flags.l;
  return (
    <div className="flex flex-wrap gap-1">
      {flags.m ? (
        <Badge variant="destructive" className="text-[9.5px] py-0 px-1.5">
          MAV
        </Badge>
      ) : null}
      {flags.p ? (
        <Badge className="bg-indigo-600 text-white border-0 text-[9.5px] py-0 px-1.5">
          Port. 344
        </Badge>
      ) : null}
      {flags.b ? (
        <Badge className="bg-emerald-600 text-white border-0 text-[9.5px] py-0 px-1.5">
          Antimicrobiano
        </Badge>
      ) : null}
      {flags.l ? (
        <Badge className="bg-sky-100 text-sky-800 border border-sky-200 text-[9.5px] py-0 px-1.5">
          Líquido
        </Badge>
      ) : null}
      {!temSelo && <span className="text-[11px] text-slate-400">Comum</span>}
    </div>
  );
}

export default function CatalogoAnvisaTab({
  medicamentosExistentes = [],
  onImportar,
  onCadastrarManual,
  isSaving = false,
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [page, setPage] = useState(1);
  const [expandidos, setExpandidos] = useState(() => new Set());

  const existentesSet = useMemo(() => {
    const set = new Set();
    (medicamentosExistentes || []).forEach((m) => {
      if (m?.deleted_at) return;
      set.add(
        chaveExistente(
          m.nome,
          m.concentracao || m.unidade_medida,
          m.apresentacao
        )
      );
    });
    return set;
  }, [medicamentosExistentes]);

  const filtrados = useMemo(() => {
    const termos = normalizeSearch(busca).split(/\s+/).filter(Boolean);
    return catalogoAnvisa.filter((item) => {
      if (filtro === "ampolas" && !String(item.a).includes("AMPOLA") && item.f !== "INJETÁVEL") {
        return false;
      }
      if (filtro === "liquidos" && !item.l) return false;
      if (filtro === "p344" && !item.p) return false;
      if (filtro === "atb" && !item.b) return false;
      if (filtro === "mav" && !item.m) return false;

      if (termos.length === 0) return true;
      const texto = normalizeSearch(
        `${item.cod || ""} ${item.n} ${item.mc || ""} ${item.c} ${item.a} ${item.g} ${item.v}`
      );
      return termos.every((t) => texto.includes(t));
    });
  }, [busca, filtro]);

  // Uma linha por ativo + concentração + forma; marca e apresentação viram detalhe.
  const grupos = useMemo(() => agruparCatalogo(filtrados), [filtrados]);

  const totalPages = Math.max(1, Math.ceil(grupos.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const gruposPagina = grupos.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const alternarGrupo = (chave) => {
    setExpandidos((prev) => {
      const proximo = new Set(prev);
      if (proximo.has(chave)) proximo.delete(chave);
      else proximo.add(chave);
      return proximo;
    });
  };

  const montarPayload = (item, padronizado, marcas = []) => {
    const concentracao = normalizarConcentracao(item.c);
    return {
      codigo: formatarCodigoMedicamento(item.cod),
      nome: item.n,
      nome_comercial: marcas.length ? marcas.join(", ") : (item.mc || ""),
      principio_ativo: item.n,
      concentracao,
      unidade_medida: concentracao,
      apresentacao: item.a,
      forma_farmaceutica: item.f,
      via_administracao: item.v,
      grupo_terapeutico: item.g,
      categoria: item.g,
      portaria_344: Boolean(item.p),
      antimicrobiano: Boolean(item.b),
      is_mav: Boolean(item.m),
      alto_risco_mav: Boolean(item.m),
      is_liquido: Boolean(item.l),
      // Líquidos agora são controlados por frasco fechado (não por mL).
      volume_frasco_ml: null,
      padronizado: Boolean(padronizado),
      origem: "Central",
      estoque_minimo: 0,
      estoque_atual: 0,
    };
  };

  const varianteJaExiste = (grupo, variante) =>
    existentesSet.has(
      chaveExistente(
        grupo.nome,
        variante.itens[0]?.c,
        variante.apresentacao
      )
    );

  const renderAcoes = (grupo, variante) => {
    if (varianteJaExiste(grupo, variante)) {
      return (
        <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold gap-1">
          <CheckCircle2 className="h-3.5 w-3.5" /> Já cadastrado
        </Badge>
      );
    }

    const item = variante.itens[0];
    return (
      <div className="flex justify-end gap-1.5">
        <Button
          size="sm"
          disabled={isSaving}
          onClick={() => onImportar(montarPayload(item, true, variante.marcas))}
          className="h-7 gap-1 rounded-lg bg-blue-600 px-2.5 text-[11px] font-bold text-white hover:bg-blue-700"
        >
          <Plus className="h-3 w-3" /> Padronizado
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isSaving}
          onClick={() => onImportar(montarPayload(item, false, variante.marcas))}
          className="h-7 gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Plus className="h-3 w-3" /> Não Padron.
        </Button>
      </div>
    );
  };

  return (
    <Card className="rounded-2xl border-slate-200/80 bg-white p-5 space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Database className="h-4 w-4 text-blue-600" />
            Catálogo Nacional Oficial — ANVISA / CMED ({catalogoAnvisa.length.toLocaleString("pt-BR")} apresentações)
          </h2>
          <p className="text-xs text-slate-500">
            Agrupado por princípio ativo + concentração + forma. A marca aparece dentro do grupo; escolha a apresentação certa ao cadastrar. Pesquise por princípio ativo, marca (ex.: Haldol, Novalgina) ou apresentação (ex.: ampola, gotas).
          </p>
        </div>
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-xs font-bold shrink-0">
          {grupos.length.toLocaleString("pt-BR")} grupo(s) · {filtrados.length.toLocaleString("pt-BR")} apresentação(ões)
        </Badge>
      </div>

      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:w-96">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar código (0001), nome, marca (Haldol, Novalgina), ampola..."
            className="h-9 pl-9 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "todos", label: "Todos" },
            { id: "ampolas", label: "Ampolas / Injetáveis", icon: Syringe },
            { id: "liquidos", label: "Líquidos / Gotas" },
            { id: "p344", label: "Portaria 344" },
            { id: "atb", label: "Antimicrobianos" },
            { id: "mav", label: "MAV / Alto Risco" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFiltro(f.id);
                setPage(1);
              }}
              className={
                filtro === f.id
                  ? "rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                  : "rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Código</TableHead>
              <TableHead>Medicamento (DCB / Marcas)</TableHead>
              <TableHead>Concentração</TableHead>
              <TableHead>Apresentação</TableHead>
              <TableHead>Via</TableHead>
              <TableHead>Classificação</TableHead>
              <TableHead className="text-right">Adicionar ao Banco</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {gruposPagina.map((grupo) => {
              const multiplas = grupo.variantes.length > 1;
              const expandido = expandidos.has(grupo.chave);
              const varianteUnica = !multiplas ? grupo.variantes[0] : null;

              return (
                <Fragment key={grupo.chave}>
                  <TableRow className="hover:bg-slate-50/70">
                    <TableCell className="whitespace-nowrap">
                      {varianteUnica ? (
                        <BadgeCodigo codigo={codigoCanonico(varianteUnica)} />
                      ) : (
                        <Badge
                          variant="outline"
                          className="font-mono text-[11px] font-bold bg-slate-50 text-slate-600 border-slate-200"
                        >
                          {grupo.totalItens} cód.
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-bold text-slate-900">{grupo.nome}</div>
                      {grupo.marcas.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {grupo.marcas.map((marca) => (
                            <span
                              key={marca}
                              className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                            >
                              {marca}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="text-[10px] text-slate-400 truncate max-w-[320px]">
                        {grupo.grupoTerapeutico}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
                      {grupo.concentracao}
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {multiplas ? (
                        <button
                          type="button"
                          aria-expanded={expandido}
                          onClick={() => alternarGrupo(grupo.chave)}
                          className="flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                        >
                          {expandido ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          {grupo.variantes.length} apresentações
                        </button>
                      ) : (
                        varianteUnica?.apresentacao
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                      {grupo.via}
                    </TableCell>
                    <TableCell className="text-xs">
                      <SelosClassificacao flags={grupo.flags} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {multiplas ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => alternarGrupo(grupo.chave)}
                          className="h-7 gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {expandido ? "Ocultar" : "Ver apresentações"}
                        </Button>
                      ) : (
                        renderAcoes(grupo, varianteUnica)
                      )}
                    </TableCell>
                  </TableRow>

                  {multiplas &&
                    expandido &&
                    grupo.variantes.map((variante) => (
                      <TableRow
                        key={`${grupo.chave}::${variante.chave}`}
                        className="bg-blue-50/30 hover:bg-blue-50/50"
                      >
                        <TableCell className="whitespace-nowrap">
                          <div className="flex flex-wrap gap-1">
                            {variante.codigos.map((codigo) => (
                              <BadgeCodigo key={codigo} codigo={codigo} />
                            ))}
                          </div>
                        </TableCell>
                        <TableCell colSpan={2} className="text-[11px] text-slate-500">
                          <span className="mr-1 text-slate-400">↳</span>
                          {variante.marcas.length
                            ? variante.marcas.join(" · ")
                            : "sem marca"}
                        </TableCell>
                        <TableCell className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {variante.apresentacao}
                        </TableCell>
                        <TableCell className="text-xs text-slate-500 whitespace-nowrap">
                          {grupo.via}
                        </TableCell>
                        <TableCell className="text-xs">
                          <SelosClassificacao flags={variante.flags} />
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {renderAcoes(grupo, variante)}
                        </TableCell>
                      </TableRow>
                    ))}
                </Fragment>
              );
            })}
            {gruposPagina.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-xs text-slate-500">
                  Nenhum medicamento encontrado no Catálogo Nacional para este filtro.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span>
            Página <strong>{safePage}</strong> de <strong>{totalPages}</strong>
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 text-xs"
            >
              Anterior
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 text-xs"
            >
              Próxima
            </Button>
          </div>
        </div>
      )}

      {onCadastrarManual && (
        <div className="border-t border-slate-100 pt-3 text-center">
          <button
            type="button"
            onClick={onCadastrarManual}
            className="text-[11px] font-medium text-slate-400 underline-offset-2 hover:text-slate-600 hover:underline cursor-pointer"
          >
            Não encontrou? Cadastrar manualmente
          </button>
        </div>
      )}
    </Card>
  );
}
