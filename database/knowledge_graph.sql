-- EventSync - Knowledge Graph Schema
-- Relational representation of entities, relationships and intents for
-- the analytics / recommendation layer.

-- Entity nodes (people, companies, events)
CREATE TABLE IF NOT EXISTS knowledge_nodes (
    id            SERIAL PRIMARY KEY,
    node_type     VARCHAR(50) NOT NULL,   -- person | company | event
    label         VARCHAR(255) NOT NULL,
    properties    JSONB DEFAULT '{}',
    created_at    TIMESTAMPTZ DEFAULT now()
);

-- Directed relationships between nodes
CREATE TABLE IF NOT EXISTS knowledge_edges (
    id            SERIAL PRIMARY KEY,
    source_id     INTEGER NOT NULL REFERENCES knowledge_nodes (id) ON DELETE CASCADE,
    target_id     INTEGER NOT NULL REFERENCES knowledge_nodes (id) ON DELETE CASCADE,
    relation_type VARCHAR(100) NOT NULL,  -- works_at | interested_in | attended
    weight        NUMERIC(4, 2) DEFAULT 1.0,
    created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_edges_source ON knowledge_edges (source_id);
CREATE INDEX IF NOT EXISTS idx_edges_target ON knowledge_edges (target_id);
