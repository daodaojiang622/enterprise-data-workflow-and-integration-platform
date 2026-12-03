import React, {useEffect} from 'react';
import { Alert, Box, Typography, Paper, Button } from '@mui/material';
import ListAltIcon from '@mui/icons-material/ListAlt';
import dayjs from 'dayjs';
import {useStore} from "../store";

export interface HomeProps {
    navigateToLogin: () => void;
    navigateToTask: (taskId: string) => void; 
    navigateToEvent: (eventId: string) => void; 
}


const Home: React.FC<HomeProps> = ({ navigateToTask, navigateToEvent }) => {
    const { events, tasks, eventsError, tasksError, reloadEvents, reloadTasks } = useStore();

    useEffect(() => {
        reloadEvents();
        reloadTasks();
    }, [reloadEvents, reloadTasks]);

    const today = dayjs().format('YYYY-MM-DD');
    const eventTitle = (eventId: string) => events.find(e => e.id === eventId)?.title ?? eventId;

    // Open tasks that are not overdue (tasks without a due date are kept)
    const filteredTasks = tasks.filter(task => !task.isCompleted && (!task.dueDate || task.dueDate >= today));

    // Events from today on (events without a date are kept)
    const filteredEvents = events.filter(event => !event.date || event.date >= today);

    return (
        <Box p={2} mt={2} ml={5} mr={15}>
            {[eventsError, tasksError].filter(Boolean).map(message => (
                <Alert key={message} severity="error" sx={{ mb: 2 }}>{message}</Alert>
            ))}
            {/* Upcoming events section */}
            <Typography variant="h4" sx={{ textAlign: 'left', marginBottom: 2, marginLeft: 2  }}>Upcoming Events</Typography>
            <Paper sx={{ p: 2, height: '150px', overflow: 'auto' }}>
                {filteredEvents.map((event) => (
                    <Box 
                        key={event.id} 
                        sx={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            mb: 1 
                        }}
                    >
                        {/* Title and Checkbox */}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '50%' }}>
                            <Typography>{event.title}</Typography>
                            <ListAltIcon
                                titleAccess={event.hasGeneratedList ? 'List generated' : 'List not generated'}
                                fontSize="small" 
                                sx={{ color: event.hasGeneratedList ? 'green' : 'darkgray' }} 
                            /> 
                        </Box>

                        {/* Date */}
                        <Typography sx={{ width: '15%', textAlign: 'center' }}>
                            {event.date}
                        </Typography>

                        {/* Details Button */}
                        <Box sx={{ width: '35%', textAlign: 'right' }}>
                            <Button
                                variant="contained"
                                disableRipple
                                aria-label={`Details for ${event.title}`}
                                onClick={() => navigateToEvent(event.id)}
                                sx={{
                                    backgroundColor: '#36a0c8',
                                    ':hover': {
                                        backgroundColor: '#1e5a70' 
                                    },
                                    ':focus': {
                                        outline: 'none'      // Ensures no outline on focus
                                    }
                                }}
                            >
                                Details
                            </Button>
                        </Box>
                    </Box>
                ))}
            </Paper>

            {/* Upcoming Tasks section */}
            <Typography variant="h4" sx={{ textAlign: 'left', margin: 2, mt: 5  }}>Upcoming Tasks</Typography>
            <Paper sx={{ p: 2, height: '150px', overflow: 'auto' }}>
                {filteredTasks.map((task) => (
                    <Box 
                        key={task.id} 
                        sx={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            mb: 1 
                        }}
                    >
                        {/* Task Name */}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '50%' }}>
                            <Typography>{eventTitle(task.event)}: {task.name}</Typography>
                        </Box>

                        {/* Date */}
                        <Typography sx={{ width: '15%', textAlign: 'center' }}>
                            {task.dueDate}
                        </Typography>

                        {/* Details Button */}
                        <Box sx={{ width: '35%', textAlign: 'right' }}>
                            <Button
                                variant="contained"
                                disableRipple
                                aria-label={`Details for ${task.name}`}
                                onClick={() => navigateToTask(task.id)}
                                sx={{
                                    backgroundColor: '#36a0c8',
                                    ':hover': {
                                        backgroundColor: '#1e5a70' 
                                    },
                                    ':focus': {
                                        outline: 'none'      // Ensures no outline on focus
                                    }
                                }}
                            >
                                Details
                            </Button>
                        </Box>
                    </Box>
                ))}
            </Paper>
        </Box>
    );
}

export default Home;
