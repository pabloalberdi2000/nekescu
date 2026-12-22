ALTER TABLE contacts ADD COLUMN property_id UUID REFERENCES properties(id) ON DELETE SET NULL;
CREATE INDEX contacts_property_id_idx ON contacts(property_id);
