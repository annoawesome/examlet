import { useState, type FormEvent } from 'react';

import { AutoGrowTextarea } from './AutoGrowTextarea';

interface NewTopicFormProps {
  onCreate: (name: string, description: string) => void;
  onCancel: () => void;
}

export function NewTopicForm({ onCreate, onCancel }: NewTopicFormProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) onCreate(name, description);
  };

  return (
    <form className="new-topic" onSubmit={onSubmit} aria-label="New topic">
      <label className="field">
        <span className="field-label">Topic name</span>
        <input
          className="input-title"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Modern Algebra"
          autoFocus
          onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        />
      </label>
      <label className="field">
        <span className="field-label">Description</span>
        <AutoGrowTextarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional. What does this topic cover?"
        />
      </label>
      <div className="new-topic-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
          Create topic
        </button>
      </div>
    </form>
  );
}
