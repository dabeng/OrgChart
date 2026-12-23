import { reservedNodeFields } from './core/ReservedFields';
interface OrgChart<T extends object = Record<string, unknown>> {
    exportSVG(filename?: string): string;
    exportTiles(settings: OrgChart.TileOptions): Promise<number>;
    exportPages(settings?: OrgChart.PageOptions): Promise<number>;
    undo(): boolean;
    redo(): boolean;
    canUndo(): boolean;
    canRedo(): boolean;
    clearHistory(): void;
    readonly chart: HTMLDivElement | null;
    readonly chartContainer: HTMLElement | null;
    init(options?: Partial<OrgChart.Options<T>>): this;
    destroy(): this;
    resetView(fit?: boolean): void;
    selectNode(id: OrgChart.Id): void;
    getNodeRef(id: OrgChart.Id): OrgChart.NodeRef<T>;
    searchNodes(query: OrgChart.NodeQuery<T>): OrgChart.Id[];
    filterNodes(query: OrgChart.NodeQuery<T>): OrgChart.Id[];
    clearFilter(): void;
    selectNodes(ids: OrgChart.Id[]): void;
    getSelectedIds(): OrgChart.Id[];
    batch(callback: () => void): void;
    loadChildren(id: OrgChart.Id, loader: OrgChart.ChildLoader<T>): Promise<void>;
    cancelLoad(id: OrgChart.Id): boolean;
    centerNode(id: OrgChart.Id, duration?: number): boolean;
    clearSelection(): void;
    getSelectedNode(): OrgChart.NodeSnapshot<T> | null;
    resetCanvasView(fit?: boolean): void;
    setOptions(options: Partial<OrgChart.Options<T>>): this;
    setOptions<K extends keyof OrgChart.Options<T>>(name: K, value: OrgChart.Options<T>[K]): this;
    attachMinimap(): void;
    detachMinimap(): void;
    updateMinimap(forceRefresh?: boolean): void;
    addAncestors(data: OrgChart.NodeData<T>, parentId: OrgChart.Id): void;
    addDescendants(data: OrgChart.Branches<T>, parent: HTMLElement | OrgChart.Id): void;
    addParent(root: HTMLElement | OrgChart.Id, data: OrgChart.NodeData<T>): void;
    addChildren(node: HTMLElement | OrgChart.Id, data: OrgChart.Branches<T>): void;
    addSiblings(node: HTMLElement | OrgChart.Id, data: OrgChart.Branches<T> | OrgChart.NodeData<T>): void;
    addSiblings(node: HTMLElement | OrgChart.Id, data: OrgChart.Branches<T>, position?: OrgChart.SiblingPosition): void;
    removeNodes(node: HTMLElement | OrgChart.Id): void;
    updateNode(id: OrgChart.Id, patch: OrgChart.NodePatch<T>): HTMLElement | null;
    getHierarchy(includeNodeData?: false): OrgChart.Hierarchy | string;
    getHierarchy(includeNodeData: true): OrgChart.Hierarchy<T> | string;
    getHierarchy(includeNodeData: boolean): OrgChart.Hierarchy | OrgChart.Hierarchy<T> | string;
    getGraph(): OrgChart.GraphData<T>;
    addTextBox(options: OrgChart.TextBox): HTMLDivElement;
    getTextBoxes(): Required<OrgChart.TextBox>[];
    copySelection(items?: HTMLElement[]): boolean;
    cutSelection(items?: HTMLElement[]): boolean;
    deleteSelection(): boolean;
    pasteSelection(point?: OrgChart.GraphPosition): boolean;
    canPaste(): boolean;
    removeTextBox(box: HTMLElement): void;
    getEdges(filter?: Partial<OrgChart.GraphEdge>): OrgChart.GraphEdge[];
    getParents(id: OrgChart.Id): OrgChart.NodeSnapshot<T>[];
    getParents(node: HTMLElement): HTMLElement[];
    getFlatDatasource(): (T & {
        id: OrgChart.Id;
        parent_id: OrgChart.Id | null;
        family_id?: string;
    })[] | string;
    getNodeState(node: HTMLElement | OrgChart.Id, relation?: OrgChart.Relation | 'self'): {
        exist: boolean;
        visible: boolean;
    };
    getParent(id: OrgChart.Id): OrgChart.NodeSnapshot<T> | null;
    getChildren(id: OrgChart.Id): OrgChart.NodeSnapshot<T>[];
    getSiblings(id: OrgChart.Id): OrgChart.NodeSnapshot<T>[];
    getRelatedNodes(id: OrgChart.Id, relation: 'parent'): OrgChart.NodeSnapshot<T> | null;
    getRelatedNodes(id: OrgChart.Id, relation: 'siblings' | 'children'): OrgChart.NodeSnapshot<T>[];
    getRelatedNodes(id: OrgChart.Id, relation: OrgChart.Relation): OrgChart.NodeSnapshot<T> | OrgChart.NodeSnapshot<T>[] | null;
    getParent(node: HTMLElement): HTMLElement | null;
    getChildren(node: HTMLElement): HTMLElement[];
    getSiblings(node: HTMLElement): HTMLElement[];
    getRelatedNodes(node: HTMLElement, relation: 'parent'): HTMLElement | null;
    getRelatedNodes(node: HTMLElement, relation: 'siblings' | 'children'): HTMLElement[];
    getRelatedNodes(node: HTMLElement, relation: OrgChart.Relation): HTMLElement | HTMLElement[] | null;
    hideParent(node: HTMLElement | OrgChart.Id): void;
    showParent(node: HTMLElement | OrgChart.Id): void;
    hideChildren(node: HTMLElement | OrgChart.Id): void;
    showChildren(node: HTMLElement | OrgChart.Id): void;
    hideSiblings(node: HTMLElement | OrgChart.Id, direction?: 'left' | 'right'): void;
    showSiblings(node: HTMLElement | OrgChart.Id, direction?: 'left' | 'right'): void;
    setChartScale(chart: HTMLElement | null, multiplier: number, anchor?: {
        x: number;
        y: number;
    }): void;
    export(filename?: string, extension?: OrgChart.Extension): Promise<HTMLCanvasElement> | false;
    exportPNG(canvas: HTMLCanvasElement, filename: string): void;
    exportPDF(canvas: HTMLCanvasElement, filename: string, scale?: number): void;
}
declare namespace OrgChart {
    type Id = string | number;
    type NodeQuery<T extends object = Record<string, unknown>> = string | ((node: NodeSnapshot<T>) => boolean);
    type ChildLoader<T extends object = Record<string, unknown>> = (parent: NodeRef<T>, signal: AbortSignal) => Branches<T> | Promise<Branches<T>>;
    interface NodeRef<T extends object = Record<string, unknown>> {
        readonly id: Id;
        readonly data: NodeSnapshot<T>;
        readonly element: HTMLElement | null;
        state(relation?: Relation | 'self'): {
            exist: boolean;
            visible: boolean;
        };
        select(): void;
        center(duration?: number): boolean;
        update(patch: NodePatch<T>): void;
        parents(): NodeSnapshot<T>[];
        children(): NodeSnapshot<T>[];
        siblings(): NodeSnapshot<T>[];
    }
    type NodeEvent<T extends object = Record<string, unknown>, D = unknown> = CustomEvent<D> & {
        readonly ref: NodeRef<T> | null;
    };
    type NodeDropEvent<T extends object = Record<string, unknown>, D = unknown> = NodeEvent<T, D> & {
        readonly parentRef: NodeRef<T> | null;
        readonly targetRef: NodeRef<T> | null;
    };
    type NodeSnapshot<T extends object = Record<string, unknown>> = Omit<NodeData<T>, 'children' | 'parentId' | 'level'>;
    interface ConnectorStyle {
        color?: string;
        width?: number;
        dashed?: boolean;
        radius?: number;
        route?: 'orthogonal' | 'straight' | 'bezier';
    }
    interface NodeStyle {
        borderColor?: string;
        borderWidth?: number;
        borderRadius?: number;
        shadowColor?: string;
        shadowBlur?: number;
        fontSize?: number;
        fontWeight?: number | 'normal' | 'bold';
        fontFamily?: string;
        hoverColor?: string;
        selectedColor?: string;
        matchColor?: string;
        backgroundColor?: string;
        color?: string;
        contentColor?: string;
        avatarSize?: number;
        avatarRadius?: number;
        badge?: string;
        badgeColor?: string;
        badgeTextColor?: string;
        statusColor?: string;
        textAlign?: 'left' | 'center' | 'right';
    }
    interface DropData<T extends object = Record<string, unknown>> {
        draggedData: NodeSnapshot<T>;
        parentData: NodeSnapshot<T> | null;
        targetData: NodeSnapshot<T>;
    }
    type NodePatch<T extends object = Record<string, unknown>> = Partial<T & {
        name: string;
        title: string;
    }> & {
        [K in typeof reservedNodeFields[number]]?: never;
    };
    type Extension = 'png' | 'pdf';
    interface Change {
        readonly kind: 'fields' | 'insert' | 'remove' | 'move' | 'replace';
        readonly id?: Id;
        readonly fields?: readonly string[];
    }
    interface ChangeSet {
        readonly source: 'edit' | 'undo' | 'redo';
        readonly changes: readonly Change[];
    }
    interface Tile {
        canvas: HTMLCanvasElement;
        x: number;
        y: number;
        width: number;
        height: number;
        index: number;
        total: number;
        scale: number;
    }
    interface TileOptions {
        width?: number;
        height?: number;
        signal?: AbortSignal;
        onProgress?(completed: number, total: number): void;
        onTile(tile: Tile): void | Promise<void>;
    }
    interface PageOptions extends Omit<TileOptions, 'onTile'> {
        margin?: number;
        orientation?: 'portrait' | 'landscape';
        filename?: string;
    }
    type Relation = 'parent' | 'children' | 'siblings';
    type SiblingPosition = 'before' | 'after';
    type Container = string | HTMLElement;
    type NodeData<T extends object = Record<string, unknown>> = T & {
        id?: Id;
        name?: string;
        title?: string;
        parent_id?: Id | null;
        children?: Branches<T>;
        className?: string;
        collapsed?: boolean;
        hybrid?: boolean;
        compact?: boolean;
    };
    type Branches<T extends object> = NodeData<T>[] | NodeData<T>[][];
    type GraphEdge = {
        from: Id;
        to: Id;
        kind?: string;
    };
    type ContextTarget<T extends object = Record<string, unknown>> = {
        type: 'canvas';
    } | {
        type: 'node';
        node: HTMLElement | null;
        data: NodeData<T>;
    } | {
        type: 'edge';
        edge: GraphEdge;
    } | {
        type: 'textBox';
        textBox: HTMLDivElement;
        editor: HTMLTextAreaElement;
    } | {
        type: 'control';
        control: Element;
    };
    type ContextMenuDetail<T extends object = Record<string, unknown>> = ContextTarget<T> & {
        target: Element;
        originalEvent: MouseEvent;
    };
    interface ContextMenuItem<T extends object = Record<string, unknown>> {
        label: string;
        disabled?: boolean;
        keepOpen?: boolean;
        action: (context: ContextMenuDetail<T>, event: MouseEvent) => void;
    }
    type ContextMenuResult<T extends object = Record<string, unknown>> = ContextMenuItem<T>[] | HTMLElement | false | null | undefined;
    type ContextMenuRequest<T extends object = Record<string, unknown>> = ContextMenuDetail<T> & {
        respondWith(result: Exclude<ContextMenuResult<T>, undefined>): void;
    };
    type ContextMenu<T extends object = Record<string, unknown>> = (context: ContextMenuDetail<T>) => ContextMenuResult<T>;
    type ReviewOptions = {
        nodeId?: string;
        nodeTitle?: string;
    };
    type NodeDifference = {
        id: string;
        before?: string;
        after?: string;
        status: 'added' | 'removed' | 'renamed' | 'unchanged';
    };
    type GraphDiff = {
        nodes: NodeDifference[];
        edges: {
            started: GraphEdge[];
            ended: GraphEdge[];
            changed: {
                before: GraphEdge;
                after: GraphEdge;
            }[];
            continuing: GraphEdge[];
        };
    };
    type EdgeType = {
        label?: string;
        lineStyle?: 'solid' | 'dashed';
    };
    type GraphPosition = {
        x: number;
        y: number;
    };
    type TextBox = GraphPosition & {
        text?: string;
        width?: number;
        height?: number;
    };
    type GraphData<T extends object = Record<string, unknown>> = {
        nodes: (NodeData<T> & {
            children?: never;
            parent_id?: never;
            graphPosition?: GraphPosition;
        })[];
        edges: GraphEdge[];
    };
    type DataSource<T extends object = Record<string, unknown>> = HTMLUListElement | NodeData<T> | Branches<T> | GraphData<T>;
    type HierarchyNode<T extends object> = T & {
        id: Id;
        children?: HierarchyNode<T>[] | HierarchyNode<T>[][];
    };
    type Hierarchy<T extends object = object> = HierarchyNode<T> | HierarchyNode<T>[][];
    type Icon = 'theme' | 'parentNode' | 'expandToUp' | 'collapseToDown' | 'collapseToLeft' | 'expandToRight' | 'backToCompact' | 'backToLoose' | 'collapsed' | 'expanded' | 'spinner';
    interface ChartOptions<T extends object = Record<string, unknown>> {
        enhancedInteractions?: boolean;
        history?: boolean | number;
        workerLayout?: boolean;
        connectorStyle?: ConnectorStyle;
        renderer?: 'dom' | 'canvas';
        data: DataSource<T>;
        dataFormat?: 'auto' | 'tree' | 'graph';
        edgeTypes?: Record<string, EdgeType>;
        contextMenu?: ContextMenu<T> | false;
        graphClipboard?: boolean;
        chartContainer?: Container;
        container?: Container;
        direction?: 't2b' | 'b2t' | 'l2r' | 'r2l';
        pan?: boolean;
        zoom?: boolean;
        minimap?: boolean;
        graphDraggable?: boolean | 'horizontal';
        zoominLimit?: number;
        zoomoutLimit?: number;
        draggable?: boolean;
        drag?: boolean;
        sortableSiblings?: boolean;
        toggleSiblingsResp?: boolean;
        visibleLevel?: number | boolean;
        verticalLevel?: number;
        nodeId?: string;
        nodeTitle?: string;
        nodeContent?: string;
        chartClass?: string;
        icons?: Partial<Record<Icon, string>>;
        exportButton?: boolean;
        exportButtonName?: string;
        exportFilename?: string;
        exportFileextension?: Extension;
        exportScale?: number;
        compact?: boolean | ((data: NodeData<T>) => boolean);
        createNode?: (node: HTMLElement, data: NodeData<T>) => void;
        nodeTemplate?: (data: NodeData<T>) => string;
        canvasTemplateMode?: 'auto' | 'native' | 'html';
        canvasAutoSize?: boolean;
        nodeStyle?: (data: NodeSnapshot<T>) => NodeStyle | undefined;
        canDrop?: (context: DropData<T>) => boolean;
        dropCriteria?: (dragged: HTMLElement, parent: HTMLElement | null, target: HTMLElement) => boolean;
        initCompleted?: (chart: HTMLDivElement) => void;
    }
    type Options<T extends object = Record<string, unknown>> = ChartOptions<T> & ({
        chartContainer: Container;
    } | {
        container: Container;
    });
    type Arguments<T extends object> = [options: Options<T>] | [container: Container, options: ChartOptions<T>];
    interface Constructor {
        compareGraphs<T extends object>(before: GraphData<T>, after: GraphData<T>, options?: ReviewOptions): GraphDiff;
        new (...args: ListArguments): OrgChart;
        new <T extends object = Record<string, unknown>>(...args: Arguments<T>): OrgChart<T>;
        (...args: ListArguments): OrgChart;
        <T extends object = Record<string, unknown>>(...args: Arguments<T>): OrgChart<T>;
    }
    type ListArguments = [options: Options & {
        data: HTMLUListElement;
    }] | [
        container: Container,
        options: ChartOptions & {
            data: HTMLUListElement;
        }
    ];
}
declare const OrgChart: OrgChart.Constructor;
export = OrgChart;

export as namespace OrgChart;
