import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Alas from "./Alas";
import Fornecedores from "./Fornecedores";
import { Building2, Hospital } from "lucide-react";

export default function Cadastros() {
  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-violet-50 border border-violet-200/80 text-violet-700 text-[11px] font-bold mb-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
            ZORION RT · Cadastros Base
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
            Cadastros
          </h1>
          <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
            Gerenciamento de Fornecedores e Alas do Hospital
          </p>
        </div>
      </div>

      <Tabs defaultValue="fornecedores" className="w-full space-y-4">
        <TabsList className="grid w-full grid-cols-2 max-w-[420px] bg-slate-100 p-1 rounded-xl border border-slate-200/80 h-auto">
          <TabsTrigger
            value="fornecedores"
            className="flex items-center gap-2 rounded-lg py-2 text-xs font-bold data-[state=active]:bg-white data-[state=active]:text-violet-700 data-[state=active]:shadow-2xs"
          >
            <Building2 className="w-4 h-4" />
            Fornecedores
          </TabsTrigger>
          <TabsTrigger
            value="alas"
            className="flex items-center gap-2 rounded-lg py-2 text-xs font-bold data-[state=active]:bg-white data-[state=active]:text-violet-700 data-[state=active]:shadow-2xs"
          >
            <Hospital className="w-4 h-4" />
            Alas do Hospital
          </TabsTrigger>
        </TabsList>
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-2xs">
          <TabsContent value="fornecedores" className="m-0 border-none outline-none">
            <Fornecedores isTab={true} />
          </TabsContent>
          <TabsContent value="alas" className="m-0 border-none outline-none">
            <Alas isTab={true} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
