"use client";

import { useState } from "react";

export type Barra = { chave: string; curto: string; longo: string; valor: number; abaixo?: number };

/** Topo do eixo num número redondo (1, 2 ou 5 vezes uma potência de dez), para a grade ficar legível. */
function topoRedondo(maior: number): number {
  if (maior <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(maior));
  return ([1, 2, 5, 10].find((m) => m * base >= maior) ?? 10) * base;
}

/**
 * Barras no tempo. Com `abaixo`, a segunda medida (mesma unidade) desce da linha
 * do zero: ganho para cima, perda para baixo. Cada barra é um botão, então o
 * teclado e o toque mostram os mesmos números que o mouse.
 */
export function GraficoBarras({ barras, formato, eixo, rotulo, rotuloAbaixo, altura = 200, vazio }: {
  barras: Barra[];
  formato: (v: number) => string;
  eixo?: (v: number) => string;
  rotulo: string;
  rotuloAbaixo?: string;
  altura?: number;
  vazio: string;
}) {
  const [foco, setFoco] = useState<number | null>(null);
  const dupla = Boolean(rotuloAbaixo);
  const maiorAcima = Math.max(0, ...barras.map((b) => b.valor));
  const maiorAbaixo = dupla ? Math.max(0, ...barras.map((b) => b.abaixo ?? 0)) : 0;
  const semDados = maiorAcima === 0 && maiorAbaixo === 0;
  const topo = topoRedondo(Math.max(maiorAcima, maiorAbaixo));
  const total = topo * (dupla ? 2 : 1);
  const marcas = dupla ? [topo, 0, -topo] : [topo, topo / 2, 0];
  const rotuloEixo = eixo ?? formato;
  // No máximo uns oito rótulos no eixo, sempre com o último.
  const salto = Math.ceil(barras.length / 8);
  const ativa = foco === null ? null : barras[foco];
  const posicao = foco === null ? 0 : ((foco + 0.5) / barras.length) * 100;

  return (
    <figure className="admin-grafico">
      {dupla ? (
        <figcaption className="admin-grafico-legenda">
          <span><i className="admin-cor-entra" />{rotulo}</span>
          <span><i className="admin-cor-sai" />{rotuloAbaixo}</span>
        </figcaption>
      ) : null}
      <div className="admin-grafico-area" style={{ height: altura }} onPointerLeave={() => setFoco(null)}>
        <div className="admin-grafico-eixo" aria-hidden="true">
          {marcas.map((m) => (
            <span key={m} style={{ bottom: `${((m + (dupla ? topo : 0)) / total) * 100}%` }}>{semDados && m !== 0 ? "" : rotuloEixo(Math.abs(m))}</span>
          ))}
        </div>
        <div className="admin-grafico-plano">
          {marcas.map((m) => (
            <hr key={m} className={m === 0 ? "zero" : undefined} style={{ bottom: `${((m + (dupla ? topo : 0)) / total) * 100}%` }} />
          ))}
          {semDados ? <p className="admin-grafico-vazio">{vazio}</p> : (
            <div className="admin-grafico-barras">
              {barras.map((b, i) => (
                <button
                  key={b.chave}
                  type="button"
                  data-foco={foco === i || undefined}
                  aria-label={`${b.longo}: ${rotulo} ${formato(b.valor)}${dupla ? `, ${rotuloAbaixo} ${formato(b.abaixo ?? 0)}` : ""}`}
                  onPointerEnter={() => setFoco(i)}
                  onFocus={() => setFoco(i)}
                  onBlur={() => setFoco(null)}
                  onClick={() => setFoco(i)}
                >
                  <i className="admin-cor-entra" style={{ height: `${(b.valor / total) * 100}%`, bottom: dupla ? "50%" : 0 }} />
                  {dupla ? <i className="admin-cor-sai" style={{ height: `${((b.abaixo ?? 0) / total) * 100}%`, top: "50%" }} /> : null}
                </button>
              ))}
            </div>
          )}
          {ativa ? (
            <div className="admin-grafico-dica" role="presentation" style={{ left: `${posicao}%`, transform: `translateX(-${posicao}%)` }}>
              <small>{ativa.longo}</small>
              <span><i className="admin-cor-entra" /><b>{formato(ativa.valor)}</b> {rotulo.toLowerCase()}</span>
              {dupla ? <span><i className="admin-cor-sai" /><b>{formato(ativa.abaixo ?? 0)}</b> {rotuloAbaixo?.toLowerCase()}</span> : null}
            </div>
          ) : null}
        </div>
      </div>
      <div className="admin-grafico-datas" aria-hidden="true">
        {barras.map((b, i) => <span key={b.chave} data-extra={((barras.length - 1 - i) / salto) % 2 === 1 || undefined}>{(barras.length - 1 - i) % salto === 0 ? b.curto : ""}</span>)}
      </div>
    </figure>
  );
}
