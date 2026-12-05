import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { categories, ZeekLogType } from '../data/zeekLogs';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { CORE_LOG_IDS } from '../lib/pivots';

interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  name: string;
  description: string;
  category: string;
  color: string;
  radius: number;
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
}

interface GraphVisualizationProps {
  data: ZeekLogType[];
  activeNodes: Set<string>;
  onNodeClick: (nodeId: string) => void;
  onIsolate: (nodeId: string) => void;
  selectedNode: string | null;
  focusIds: Set<string> | null;
  linkLabel: string | null;
  onShowCore: () => void;
  onShowAll: () => void;
  onShowNone: () => void;
}

function endId(node: string | GraphNode): string {
  return typeof node === 'string' ? node : node.id;
}

export const GraphVisualization: React.FC<GraphVisualizationProps> = ({
  data,
  activeNodes,
  onNodeClick,
  onIsolate,
  selectedNode,
  focusIds,
  linkLabel,
  onShowCore,
  onShowAll,
  onShowNone,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [tip, setTip] = useState<{ x: number; y: number; id: string } | null>(null);
  const positions = useRef(new Map<string, { x: number; y: number }>());
  const onClickRef = useRef(onNodeClick);
  const onIsolateRef = useRef(onIsolate);
  const applyRef = useRef<() => void>(() => {});
  const styleRef = useRef({ selectedNode, focusIds, linkLabel });
  styleRef.current = { selectedNode, focusIds, linkLabel };
  const apiRef = useRef<{ zoomBy: (factor: number) => void; fit: () => void }>({
    zoomBy: () => {},
    fit: () => {},
  });
  onClickRef.current = onNodeClick;
  onIsolateRef.current = onIsolate;

  const activeKey = [...activeNodes].sort().join('|');
  const focusKey = focusIds ? [...focusIds].sort().join('|') : '';

  useEffect(() => {
    const element = svgRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const rect = element.getBoundingClientRect();
      setDimensions(previous => (
        Math.abs(previous.width - rect.width) < 8 && Math.abs(previous.height - rect.height) < 8
          ? previous
          : { width: rect.width, height: rect.height }
      ));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!svgRef.current || dimensions.width < 40 || dimensions.height < 40) return;

    const savedPositions = positions.current;
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const filtered = data.filter(log => activeNodes.has(log.id));
    if (filtered.length === 0) return;

    const nodes: GraphNode[] = filtered.map(log => {
      const connections = log.relatedLogs.filter(id => activeNodes.has(id)).length;
        const saved = savedPositions.get(log.id);
      return {
        id: log.id,
        name: log.name,
        description: log.description,
        category: log.category,
        color: log.color,
        radius: 15 + Math.min(connections, 8) * 1.6,
        x: saved?.x ?? dimensions.width / 2 + (Math.random() - 0.5) * 40,
        y: saved?.y ?? dimensions.height / 2 + (Math.random() - 0.5) * 40,
      };
    });

    const links: GraphLink[] = [];
    const seen = new Set<string>();
    filtered.forEach(log => {
      log.relatedLogs.forEach(relatedId => {
        if (!activeNodes.has(relatedId) || relatedId === log.id) return;
        const key = [log.id, relatedId].sort().join('::');
        if (seen.has(key)) return;
        seen.add(key);
        links.push({ source: log.id, target: relatedId });
      });
    });

    const categoriesPresent = [...new Set(nodes.map(node => node.category))];
    const categoryIndex = new Map(categoriesPresent.map((category, index) => [category, index]));
    const columns = Math.max(1, Math.ceil(Math.sqrt(categoriesPresent.length)));
    const distance = nodes.length > 18 ? 96 : 128;
    const charge = nodes.length > 18 ? -220 : -340;

    const simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink<GraphNode, GraphLink>(links).id(node => node.id).distance(distance))
      .force('charge', d3.forceManyBody().strength(charge))
      .force('center', d3.forceCenter(dimensions.width / 2, dimensions.height / 2))
      .force('collision', d3.forceCollide<GraphNode>().radius(node => node.radius + 26))
      .force('x', d3.forceX<GraphNode>(node => {
        const index = categoryIndex.get(node.category) ?? 0;
        return ((index % columns) + 0.5) * (dimensions.width / columns);
      }).strength(0.045))
      .force('y', d3.forceY<GraphNode>(node => {
        const index = categoryIndex.get(node.category) ?? 0;
        const row = Math.floor(index / columns);
        const rows = Math.ceil(categoriesPresent.length / columns);
        return ((row + 0.5) * dimensions.height) / rows;
      }).strength(0.045));

    const root = svg.append('g');
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.35, 2.6])
      .filter(event => event.type !== 'dblclick' && !event.button)
      .on('zoom', event => {
        root.attr('transform', event.transform.toString());
      });
    svg.call(zoom);

    const defs = svg.append('defs');
    const glow = defs.append('filter').attr('id', 'node-glow');
    glow.append('feGaussianBlur').attr('stdDeviation', 2.2).attr('result', 'blur');
    const merge = glow.append('feMerge');
    merge.append('feMergeNode').attr('in', 'blur');
    merge.append('feMergeNode').attr('in', 'SourceGraphic');

    const link = root.append('g')
      .selectAll<SVGPathElement, GraphLink>('path')
      .data(links)
      .enter()
      .append('path')
      .attr('fill', 'none')
      .attr('stroke', 'var(--link)')
      .attr('stroke-width', 1.25);

    const linkLabels = root.append('g')
      .selectAll<SVGTextElement, GraphLink>('text')
      .data(links)
      .enter()
      .append('text')
      .attr('font-size', 10)
      .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .attr('fill', 'var(--accent)')
      .attr('text-anchor', 'middle')
      .attr('stroke', 'var(--bg)')
      .attr('stroke-width', 4)
      .attr('paint-order', 'stroke')
      .style('font-weight', 600)
      .style('pointer-events', 'none');

    const rings = root.append('g')
      .selectAll<SVGCircleElement, GraphNode>('circle')
      .data(nodes)
      .enter()
      .append('circle')
      .attr('class', 'nx-ring')
      .attr('fill', 'none')
      .attr('stroke', '#e7b84a')
      .attr('r', node => node.radius + 7)
      .style('pointer-events', 'none')
      .style('display', 'none');

    let dragged = false;
    const node = root.append('g')
      .selectAll<SVGCircleElement, GraphNode>('circle')
      .data(nodes)
      .enter()
      .append('circle')
      .attr('r', d => d.radius)
      .attr('fill', d => d.color)
      .attr('stroke', 'var(--bg)')
      .attr('stroke-width', 2)
      .style('filter', 'url(#node-glow)')
      .style('cursor', 'pointer')
      .call(d3.drag<SVGCircleElement, GraphNode>()
        .on('start', (event, d) => {
          dragged = false;
          if (!event.active) simulation.alphaTarget(0.25).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event, d) => {
          dragged = true;
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }))
      .on('click', (event, d) => {
        event.stopPropagation();
        if (dragged) {
          dragged = false;
          return;
        }
        onClickRef.current(d.id);
      })
      .on('dblclick', (event, d) => {
        event.stopPropagation();
        event.preventDefault();
        onIsolateRef.current(d.id);
      })
      .on('mouseover', (event, d) => {
        d3.select(event.currentTarget).transition().duration(140).attr('r', d.radius * 1.16);
        const box = wrapRef.current?.getBoundingClientRect();
        if (box) {
          setTip({ x: event.clientX - box.left + 14, y: event.clientY - box.top + 14, id: d.id });
        }
      })
      .on('mouseout', (event, d) => {
        d3.select(event.currentTarget).transition().duration(160).attr('r', d.radius);
        setTip(null);
        applyRef.current();
      });

    const labels = root.append('g')
      .selectAll<SVGTextElement, GraphNode>('text')
      .data(nodes)
      .enter()
      .append('text')
      .text(d => d.id)
      .attr('font-size', 11)
      .attr('font-weight', 600)
      .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .attr('fill', 'var(--text)')
      .attr('text-anchor', 'middle')
      .attr('dy', d => d.radius + 16)
      .style('pointer-events', 'none');

    const curve = (d: GraphLink) => {
      const source = d.source as GraphNode;
      const target = d.target as GraphNode;
      const sx = source.x ?? 0;
      const sy = source.y ?? 0;
      const tx = target.x ?? 0;
      const ty = target.y ?? 0;
      const dx = tx - sx;
      const dy = ty - sy;
      const length = Math.hypot(dx, dy) || 1;
      const bend = 16;
      const mx = (sx + tx) / 2 + (-dy / length) * bend;
      const my = (sy + ty) / 2 + (dx / length) * bend;
      return `M${sx},${sy} Q${mx},${my} ${tx},${ty}`;
    };

    simulation.on('tick', () => {
      link.attr('d', curve);
      linkLabels
        .attr('x', d => (((d.source as GraphNode).x ?? 0) + ((d.target as GraphNode).x ?? 0)) / 2)
        .attr('y', d => (((d.source as GraphNode).y ?? 0) + ((d.target as GraphNode).y ?? 0)) / 2 - 6);
      node.attr('cx', d => d.x ?? 0).attr('cy', d => d.y ?? 0);
      rings.attr('cx', d => d.x ?? 0).attr('cy', d => d.y ?? 0);
      labels.attr('x', d => d.x ?? 0).attr('y', d => d.y ?? 0);
    });

    applyRef.current = () => {
      const style = styleRef.current;
      node
        .attr('stroke', d => (d.id === style.selectedNode ? '#e7b84a' : 'var(--bg)'))
        .attr('stroke-width', d => (d.id === style.selectedNode ? 3 : 2))
        .style('opacity', d => (!style.focusIds || style.focusIds.has(d.id) ? 1 : 0.12));
      labels.style('opacity', d => (!style.focusIds || style.focusIds.has(d.id) ? 1 : 0.16));
      rings.style('display', d => (d.id === style.selectedNode ? null : 'none'));
      link
        .attr('stroke', d => {
          const hot = !!style.focusIds && style.focusIds.has(endId(d.source)) && style.focusIds.has(endId(d.target));
          return hot ? 'var(--accent)' : 'var(--link)';
        })
        .attr('stroke-width', d => {
          const source = endId(d.source);
          const target = endId(d.target);
          const hot = !!style.focusIds && style.focusIds.has(source) && style.focusIds.has(target);
          const touch = source === style.selectedNode || target === style.selectedNode;
          return hot && touch ? 2.4 : 1.2;
        })
        .style('opacity', d => {
          if (!style.focusIds) return 0.9;
          return style.focusIds.has(endId(d.source)) && style.focusIds.has(endId(d.target)) ? 1 : 0.06;
        })
        .classed('nx-link-flow', d => {
          if (!style.focusIds) return false;
          const source = endId(d.source);
          const target = endId(d.target);
          return style.focusIds.has(source) && style.focusIds.has(target) && (source === style.selectedNode || target === style.selectedNode);
        });
      linkLabels
        .text(() => style.linkLabel ?? '')
        .style('opacity', d => {
          if (!style.linkLabel || !style.focusIds) return 0;
          const source = endId(d.source);
          const target = endId(d.target);
          return style.focusIds.has(source) && style.focusIds.has(target) && (source === style.selectedNode || target === style.selectedNode) ? 1 : 0;
        });
    };
    applyRef.current();

    apiRef.current = {
      zoomBy: factor => {
        svg.transition().duration(220).call(zoom.scaleBy, factor);
      },
      fit: () => {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        nodes.forEach(item => {
          const x = item.x ?? 0;
          const y = item.y ?? 0;
          minX = Math.min(minX, x - item.radius);
          maxX = Math.max(maxX, x + item.radius);
          minY = Math.min(minY, y - item.radius - 8);
          maxY = Math.max(maxY, y + item.radius + 22);
        });
        const width = Math.max(40, maxX - minX);
        const height = Math.max(40, maxY - minY);
        const scale = Math.max(0.4, Math.min(1.7, 0.86 / Math.max(width / dimensions.width, height / dimensions.height)));
        const tx = dimensions.width / 2 - scale * (minX + width / 2);
        const ty = dimensions.height / 2 - scale * (minY + height / 2);
        svg.transition().duration(420).call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
      },
    };

    return () => {
      nodes.forEach(item => {
        if (item.x != null && item.y != null) savedPositions.set(item.id, { x: item.x, y: item.y });
      });
      simulation.stop();
    };
  }, [data, activeKey, dimensions.width, dimensions.height, activeNodes]);

  useEffect(() => {
    applyRef.current();
  }, [focusKey, selectedNode, linkLabel]);

  const tipped = tip ? data.find(log => log.id === tip.id) : null;
  const visibleCategories = categories.filter(category => data.some(log => activeNodes.has(log.id) && log.category === category.id));
  const coreOn = CORE_LOG_IDS.length === activeNodes.size && CORE_LOG_IDS.every(id => activeNodes.has(id));
  const allOn = data.length > 0 && data.every(log => activeNodes.has(log.id));
  const mode = activeNodes.size === 0 ? 'none' : allOn ? 'all' : coreOn ? 'core' : 'custom';

  return (
    <div ref={wrapRef} className="nx-stage">
      <svg ref={svgRef} className="absolute inset-0 w-full h-full" role="img" aria-label="Zeek log relationship graph" />

      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
        <div className="nx-seg">
          <button type="button" className={mode === 'core' ? 'is-on' : ''} onClick={onShowCore}>Core</button>
          <button type="button" className={mode === 'all' ? 'is-on' : ''} onClick={onShowAll}>All</button>
          <button type="button" className={mode === 'none' ? 'is-on' : ''} onClick={onShowNone}>None</button>
        </div>
      </div>

      <div className="absolute top-3 right-3 z-10 flex gap-1">
        <button type="button" className="nx-icon-btn" aria-label="Zoom in" onClick={() => apiRef.current.zoomBy(1.25)}><Plus className="w-4 h-4" /></button>
        <button type="button" className="nx-icon-btn" aria-label="Zoom out" onClick={() => apiRef.current.zoomBy(0.8)}><Minus className="w-4 h-4" /></button>
        <button type="button" className="nx-icon-btn" aria-label="Fit graph" onClick={() => apiRef.current.fit()}><Maximize2 className="w-4 h-4" /></button>
      </div>

      <div className="absolute top-14 left-3 z-10 flex flex-wrap gap-x-3 gap-y-1 max-w-[46%] pointer-events-none">
        {visibleCategories.map(category => (
          <span key={category.id} className="inline-flex items-center gap-1.5 text-[11px] nx-muted">
            <i className="w-2 h-2 rounded-full" style={{ background: category.color }} />
            {category.name}
          </span>
        ))}
      </div>

      <div className="absolute top-14 right-3 z-10 text-[11px] nx-muted pointer-events-none text-right">
        <div>{activeNodes.size} on the graph</div>
        <div>drag · scroll · double-click isolates</div>
      </div>

      {tipped && tip && (
        <div
          className="absolute z-20 nx-card px-3 py-2 pointer-events-none max-w-[220px]"
          style={{ left: tip.x, top: tip.y }}
        >
          <div className="nx-mono text-sm">{tipped.id}.log</div>
          <div className="text-xs nx-muted mt-1">{tipped.description}</div>
        </div>
      )}

      {activeNodes.size === 0 && (
        <div className="absolute inset-0 flex items-center justify-center z-[1]">
          <div className="text-center">
            <div className="nx-kicker mb-2">Graph</div>
            <h3 className="text-lg font-semibold">Nothing is lit</h3>
            <p className="text-sm nx-muted mt-1 mb-4">Turn a log on, or restore the core set.</p>
            <button type="button" className="nx-btn is-on" onClick={onShowCore}>Show core logs</button>
          </div>
        </div>
      )}
    </div>
  );
};
