import { ListItemButton, ListItemText } from '@mui/material';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import { listItemStyle } from '../Utils/Style';
import type { Task } from '../Types/types';

interface TaskListItemProps {
    task: Task;
    isSelected: boolean;
    onSelect: (task: Task) => void;
}

const TaskListItem: React.FC<TaskListItemProps> = ({ task, isSelected, onSelect }) => (
    <ListItemButton
        selected={isSelected}
        onClick={() => onSelect(task)}
        sx={listItemStyle}
    >
        <ListItemText
            primary={task.name}
            sx={{
                color: isSelected ? 'purple' : 'inherit',
                wordWrap: 'break-word',
                overflowWrap: 'break-word',
            }}
        />
        <TaskAltIcon
            titleAccess={task.isCompleted ? 'Completed' : 'Not completed'}
            sx={{
                color: task.isCompleted ? 'green' : 'darkgray',
                marginLeft: 1,
                fontSize: 18,
            }}
        />
    </ListItemButton>
);

export default TaskListItem;
